import { indexWords, spanishExtras } from "./lexicon.js";
import { closeHistory } from "@tiptap/pm/history";
export const tokenize = /\p{L}+(?:['’]\p{L}+)*/gu;
const storage = "writter:catalogs:" + new URL(".", location.href).pathname;
function load() {
  try {
    const items = JSON.parse(localStorage.getItem(storage));
    if (Array.isArray(items) && items.length) return items;
  } catch {}
  return [{ name: "Personal", words: [] }];
}
export function personal(languages) {
  const words = load().flatMap((c) => c.words);
  if (languages.includes("es")) words.push(...spanishExtras);
  return indexWords(words);
}
export function catalogEditor({ modal, esc, review, back }) {
  const items = load();
  function show(i) {
    const item = items[i];
    modal(
      "<h2>Word catalogs</h2><p>Saved in this browser for all writings. Include accents and ñ for spelling suggestions.</p>" +
        '<div class="reviewActions"><select aria-label="Catalog" id="catalogList">' +
        items
          .map(
            (c, j) =>
              '<option value="' +
              j +
              '" ' +
              (i === j ? "selected" : "") +
              ">" +
              esc(c.name) +
              "</option>",
          )
          .join("") +
        '</select><button id="addList">+ New catalog</button></div>' +
        '<form id="catalogForm"><label>Name<input name="catalogName" required value="' +
        esc(item.name) +
        '"></label><label>Words · paste a list or import a UTF-8 file<textarea rows="7" name="words">' +
        esc(item.words.join("\n")) +
        "</textarea></label>" +
        '<label>Append TXT or CSV<input type="file" accept=".txt,.csv" id="importWords"></label><div class="reviewActions"><button class="primary">Save catalogs</button><button type="button" id="cancelList">Cancel</button></div></form>',
    );
    const form = document.querySelector("#catalogForm"),
      list = document.querySelector("#catalogList");
    const sync = () => {
      item.name = form.elements.catalogName.value.trim() || "Personal";
      item.words = [
        ...new Set(
          form.elements.words.value.normalize("NFC").match(tokenize) || [],
        ),
      ];
    };
    list.onchange = () => {
      sync();
      show(Number(list.value));
    };
    document.querySelector("#addList").onclick = () => {
      sync();
      items.push({ name: "New catalog", words: [] });
      show(items.length - 1);
      document.querySelector("[name=catalogName]").select();
    };
    document.querySelector("#importWords").onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const submit = form.querySelector(".primary");
      submit.disabled = true;
      try {
        const text = await f.text();
        form.elements.words.value += "\n" + text;
      } catch {
        alert("Could not read the file.");
      } finally {
        submit.disabled = false;
      }
    };
    document.querySelector("#cancelList").onclick = back;
    form.onsubmit = (e) => {
      e.preventDefault();
      sync();
      if (save(items)) {
        review();
        back();
      }
    };
  }
  show(0);
}
function save(items) {
  try {
    localStorage.setItem(storage, JSON.stringify(items));
    return true;
  } catch {
    alert("Browser storage is full. Try a smaller catalog.");
    return false;
  }
}
// Paragraph offsets count each hard break as one character, just like ProseMirror.
function occurrences(doc) {
  const map = new Map();
  doc.forEach((block, pos) => {
    const line = block.textBetween(0, block.content.size, "", "\n");
    for (const m of line.matchAll(tokenize)) {
      const word = m[0],
        from = pos + 1 + m.index;
      if (!map.has(word)) map.set(word, []);
      map
        .get(word)
        .push({ from, to: from + word.length, line, index: m.index });
    }
  });
  return map;
}
export async function openReview(opts) {
  const { editor, api, modal, esc, langs, review, toast } = opts;
  const ignored = new Set();
  const dialog = document.querySelector("dialog");
  modal('<h2>Spelling</h2><div id="reviewBox">Checking…</div>');
  const box = dialog.querySelector("#reviewBox");
  const live = () => dialog.open && box.isConnected && !editor.isDestroyed;
  async function scan(finish = false) {
    const snapshot = editor.state.doc,
      matches = occurrences(snapshot),
      dict = personal(langs());
    const words = [...matches.keys()].filter(
      (w) => !ignored.has(w) && !dict.accepts(w),
    );
    const bad = words.length
      ? await api("spell", { words, languages: langs(), live: true })
      : [];
    if (!live()) return;
    if (editor.state.doc !== snapshot) return scan(finish);
    if (!bad.length && finish) {
      dialog.close();
      toast("Review complete");
      return;
    }
    box.innerHTML =
      '<div class="reviewActions"><span>' +
      (bad.length ? bad.length + " words to review" : "All words recognized.") +
      '</span><button id="catalogs" class="outline">Word catalogs</button></div><div id="currentWord"></div><div class="reviewWords"></div>';
    box.querySelector("#catalogs").onclick = () =>
      catalogEditor({ ...opts, back: () => openReview(opts).catch(fail) });
    if (!bad.length) return;
    const queue = box.querySelector(".reviewWords");
    queue.innerHTML = bad
      .map(
        (w) => '<button data-do="word:' + esc(w) + '">' + esc(w) + "</button>",
      )
      .join("");
    const area = box.querySelector("#currentWord");
    let turn = 0;
    async function select(word) {
      const token = ++turn;
      const list = matches.get(word),
        { index, line } = list[0],
        end = index + word.length;
      queue
        .querySelectorAll("button")
        .forEach((b) => b.classList.toggle("chosen", b.textContent === word));
      area.innerHTML =
        "<h3>" +
        esc(word) +
        " · " +
        list.length +
        '</h3><p class="excerpt">' +
        esc(line.slice(Math.max(0, index - 55), index)) +
        "<mark>" +
        esc(word) +
        "</mark>" +
        esc(line.slice(end, end + 55)) +
        '</p><div class="reviewActions" id="suggestions">Checking…</div>' +
        '<form class="reviewActions"><input aria-label="Replacement" required name="replacement" value="' +
        esc(word) +
        '"><button class="primary">Replace</button></form>' +
        '<div class="reviewActions"><label><input type="checkbox" id="every"> Replace all (' +
        list.length +
        ')</label><button id="ignore">Skip word</button><button id="learn">Add to personal</button></div>';
      const form = area.querySelector("form"),
        field = form.elements.replacement;
      function next() {
        area.inert = true;
        queue.inert = true;
        scan(true).catch(fail);
      }
      function replace(value) {
        if (!live() || editor.state.doc !== snapshot) return;
        const text = value.trim();
        if (!text || text === word) {
          field.select();
          return;
        }
        const tr = closeHistory(editor.state.tr);
        const targets = area.querySelector("#every").checked ? list : [list[0]];
        for (const { from, to } of [...targets].reverse()) {
          const marks = snapshot.resolve(from).nodeAfter?.marks || [];
          tr.replaceWith(from, to, editor.schema.text(text, marks));
        }
        editor.view.dispatch(tr);
        next();
      }
      form.onsubmit = (e) => {
        e.preventDefault();
        replace(field.value);
      };
      area.querySelector("#ignore").onclick = () => {
        ignored.add(word);
        next();
      };
      area.querySelector("#learn").onclick = () => {
        const items = load();
        items[0].words.push(word);
        if (save(items)) {
          review();
          next();
        }
      };
      const choices = area.querySelector("#suggestions");
      const suggestions = await api("suggest", {
        word: word.replaceAll("’", "'"),
        languages: langs(),
      });
      if (!live() || token !== turn || !choices.isConnected) return;
      const results = [...new Set([...dict.suggest(word), ...suggestions])]
        .filter((w) => w !== word)
        .slice(0, 12);
      choices.textContent = results.length ? "" : "Type a correction below.";
      for (const suggestion of results) {
        const b = document.createElement("button");
        b.textContent = suggestion;
        b.className = "outline";
        b.dataset.do = "fix:" + suggestion;
        b.onclick = (e) => {
          e.stopPropagation();
          replace(suggestion);
        };
        choices.append(b);
      }
    }
    queue.onclick = (e) => {
      e.stopPropagation();
      if (e.target.closest("button"))
        select(e.target.closest("button").textContent).catch(fail);
    };
    await select(bad[0]);
  }
  function fail(e) {
    if (live()) box.textContent = e.message;
    else toast(e.message);
  }
  await scan().catch(fail);
}
