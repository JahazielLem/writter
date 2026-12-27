import { personal, tokenize, openReview, catalogEditor } from "./review.js";
import { works, paintVoices, roleCard, previewRole } from "./voice-profile.js";
import { validVoice } from "./voice-runs.js";
import { voiceRuns } from "./voice-runs.js";
import {
  VoiceSpan,
  VoiceSign,
  applyVoice,
  currentVoice,
  pairFor,
} from "./voices.js";
import { motifGuide } from "./example.js";
import signGuide from "./docs/signos.md";
import { handlePaste, showRules } from "./rules.js";
import { localAPI, restoreLibrary } from "./local.js";
import { TextQuote } from "lucide";
import { Editor, Extension, generateHTML } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import {
  Image as ImageIcon,
  Feather,
  PanelLeft,
  PanelRight,
  ChevronDown,
  ChevronRight,
  Plus,
  Check,
  CloudCheck,
  Download,
  Maximize,
  Minimize,
  Undo2,
  Redo2,
  Bold,
  Italic,
  Strikethrough,
  Quote,
  SpellCheck,
  BookOpen,
  NotebookPen,
  Search,
  Sparkles,
  AudioLines,
  Sun,
  Moon,
  MessagesSquare,
  Library,
  ArrowUpRight,
  ArrowUp,
  ArrowDown,
  Expand,
  X,
  Ellipsis,
  FileText,
  Pin,
  CornerDownLeft,
  Pencil,
  Focus,
  SquarePen,
  BookMarked,
  Minus,
  ExternalLink,
  GripVertical,
  Clipboard,
  Eye,
  Settings2,
  Trash2,
} from "lucide";
const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)];
const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const icon = (i, size = 17) =>
  '<svg viewBox="0 0 24 24" width="' +
  size +
  '" height="' +
  size +
  '" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
  i
    .map(
      ([tag, a]) =>
        "<" +
        tag +
        " " +
        Object.entries(a)
          .map(([k, v]) => k + '="' + v + '"')
          .join(" ") +
        "/>",
    )
    .join("") +
  "</svg>";
const btn = (id, i, label = "", tip = "", cl = "") =>
  '<button type="button" data-do="' +
  id +
  '" class="' +
  cl +
  '" title="' +
  esc(tip || label) +
  '" aria-label="' +
  esc(tip || label) +
  '">' +
  (i ? icon(i) : "") +
  label +
  "</button>";
const num = (n) => String(n).padStart(2, "0"),
  uid = () => crypto.randomUUID();
const lines = (d) =>
  d.content?.map((p) => p.content?.map((t) => t.text ?? "\n").join("") || "") ||
  [];
const plain = (d) => lines(d).join("\n");
const para = (text = "", voice = "self") => ({
  type: "paragraph",
  attrs: { voice },
  content: text ? [{ type: "text", text }] : [],
});
const defaults = {
  self: ["The self", Sun, "Recounts experience"],
  inner: ["Inner voice", Moon, "Questions and challenges"],
  dialog: ["Dialogue", MessagesSquare, "Speaks to another"],
  echo: ["Echo", Quote, "Recalls words"],
};
let voices = defaults;
const profilesKey =
  "writter:voice-profiles:" + new URL(".", location.href).pathname;
const initialProfile = { id: "default", name: "Default", roles: {} };
function profiles() {
  try {
    const saved = JSON.parse(localStorage.getItem(profilesKey));
    if (saved?.items?.length) {
      if (!saved.items.some((p) => p.id === works.id)) {
        saved.items.unshift(works);
        if (
          saved.active === "default" &&
          !Object.keys(saved.items.find((p) => p.id === "default")?.roles || {})
            .length
        )
          saved.active = works.id;
      }
      return saved;
    }
  } catch {}
  return { active: works.id, items: [works, initialProfile] };
}
let profile = initialProfile;
function loadVoices() {
  const data = profiles();
  profile = data.items.find((item) => item.id === data.active) || data.items[0];
  const keys = [
    ...new Set([
      ...Object.keys(defaults),
      ...Object.keys(profile.roles).filter(validVoice),
    ]),
  ];
  voices = Object.fromEntries(
    keys.map((key) => {
      const [name, icon, desc] = defaults[key] || ["Voice", TextQuote, ""];
      const role = profile.roles[key] || book.labels?.[key];
      return [key, [role?.name || name, icon, role?.desc ?? desc]];
    }),
  );
  paintVoices(keys, profile.roles);
}
function profileControls() {
  return (
    '<div class="profileControls"><select aria-label="Voice profile" id="voiceProfile">' +
    profiles()
      .items.map(
        (item) =>
          '<option value="' +
          esc(item.id) +
          '" ' +
          (item.id === profile.id ? "selected" : "") +
          ">" +
          esc(item.name) +
          "</option>",
      )
      .join("") +
    "</select>" +
    btn("newProfile", Plus, "", "New voice profile") +
    "</div>"
  );
}
function renderVoices() {
  loadVoices();
  if ($("#voiceChoices")) {
    $("#voiceChoices").innerHTML =
      profileControls() +
      '<div class="voiceHint">Select words, or place the cursor on a line.</div>' +
      voiceRows();
    $("#voiceProfile").onchange = (e) => saveProfile(e.target.value);
  }
  refresh();
}
function saveProfile(id, item) {
  const data = profiles();
  if (item) {
    const found = data.items.findIndex((p) => p.id === id);
    if (found < 0) data.items.push(item);
    else data.items[found] = item;
  }
  data.active = id;
  try {
    localStorage.setItem(profilesKey, JSON.stringify(data));
  } catch {
    toast("Could not save the profile. Check browser storage.");
  }
  renderVoices();
}
window.addEventListener("storage", (e) => {
  if (e.key === profilesKey && editor) renderVoices();
});
let secondaryActive = false;
function targetEditor() {
  return secondaryActive && side?.ed && !side.ed.isDestroyed ? side.ed : editor;
}

let mapTemplate = motifGuide;
const modes = [
  "Notes",
  "Idea development",
  "Corrections",
  "Conversation",
  "Final edit",
];
const ext = [
  VoiceSpan,
  VoiceSign,
  StarterKit.configure({
    heading: false,
    blockquote: false,
    bulletList: false,
    orderedList: false,
    codeBlock: false,
    horizontalRule: false,
    link: false,
  }),
  Extension.create({
    name: "voices",
    addGlobalAttributes() {
      return [
        {
          types: ["paragraph"],
          attributes: {
            voice: {
              default: "self",
              parseHTML: (e) =>
                validVoice(e.dataset.voice) ? e.dataset.voice : "self",
              renderHTML: (a) => ({ "data-voice": a.voice }),
            },
            gap: {
              default: false,
              keepOnSplit: false,
              renderHTML: (a) => (a.gap ? { class: "gap" } : {}),
            },
          },
        },
      ];
    },
  }),
];
let docs = [],
  book,
  doc,
  editor,
  side,
  pane = "voices",
  activeBook = "",
  libraryFilter = "all",
  librarySearch = "",
  browsingBooks = false,
  collapsed = new Set(),
  mode = 0,
  models = [],
  query = "",
  timer,
  status = "Saved",
  dirty = new Set(),
  saving = false,
  failed = false,
  tabDraft = {},
  pending = new Set(),
  focus = false;

const by = (id) => docs.find((x) => x.id === id);
const writings = () =>
  docs
    .filter((d) => d.content)
    .sort((a, b) => (b.created || 0) - (a.created || 0));
const books = () => docs.filter((d) => d.kind === "book");
// Old libraries store order on a chapter. Keep those rows intact until the book is edited.
const entries = (b) =>
  b.entries ??
  docs
    .filter((d) => d.kind === "chapter" && d.book === b.id)
    .sort((a, b) => a.order - b.order)
    .map((d) => ({ id: d.id, part: d.part }));
const memberships = (d) =>
  books().filter((b) => entries(b).some((x) => x.id === d.id));
const chapters = () =>
  activeBook
    ? entries(book).map((e, i) => ({ ...by(e.id), part: e.part, order: i + 1 }))
    : [{ ...doc, order: 1, part: "Writing" }];
const loose = () =>
  docs.filter((d) => d.kind === "note" && d.parent === doc.id);
const languages = {
  es: "Spanish",
  en: "English",
  fr: "French",
  de: "German",
  it: "Italian",
  pt: "Portuguese",
};
const langs = (d = doc) => d.languages || ["es"];
const theme = () => document.documentElement.dataset.theme;
function applyTheme(value) {
  document.documentElement.dataset.theme = value;
}
applyTheme(
  localStorage.theme ||
    (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"),
);
window.addEventListener("storage", (e) => {
  if (e.key === "theme") {
    applyTheme(e.newValue);
    top();
  }
});
async function api(path, data) {
  if (LOCAL_ONLY) return localAPI(path, data);
  const r = await fetch(
    "/" + path,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {},
  );
  const result = await r.json();
  if (!r.ok) throw Error(result);
  return result;
}
let notice;
function toast(msg) {
  $("#toast").textContent = msg;
  $("#toast").classList.add("show");
  clearTimeout(notice);
  notice = setTimeout(() => $("#toast").classList.remove("show"), 4200);
}
function saved(s) {
  status = s;
  if ($("#saved")) {
    $("#saved").innerHTML =
      icon(s === "Saved" ? (LOCAL_ONLY ? Check : CloudCheck) : Ellipsis) +
      "<span>" +
      s +
      "</span>";
    $("#saved").title = s;
    $("#saved").setAttribute("aria-label", s);
    $("#saved").classList.toggle("warning", s === "Save failed");
  }
}
function change(d) {
  if (!docs.includes(d)) return;
  dirty.add(d);
  saved("Saving…");
  clearTimeout(timer);
  timer = setTimeout(flush, 280);
}
const bc =
  typeof BroadcastChannel === "undefined"
    ? { postMessage() {} }
    : new BroadcastChannel("writter-" + new URL(".", location.href).pathname);
async function flush() {
  if (failed) {
    saved("Save failed");
    return;
  }
  if (saving) return;
  saving = true;
  while (dirty.size) {
    const d = [...dirty][0];
    dirty.delete(d);
    try {
      d.rev = await api("save", d);
      bc.postMessage(d.id);
    } catch (e) {
      dirty.add(d);
      failed = true;
      saved("Save failed");
      toast(e.message);
      break;
    }
  }
  saving = false;
  if (!failed) saved("Saved");
}
window.onbeforeunload = (e) => {
  if (saving || dirty.size) {
    flush();
    e.preventDefault();
    e.returnValue = true;
  }
};
document.onvisibilitychange = () => {
  if (document.hidden) flush();
};
bc.onmessage = async ({ data: id }) => {
  if (id?.removed) {
    if (
      saving ||
      [...dirty].some(
        (d) => d.id === id.removed || id.updates.some((u) => u.id === d.id),
      )
    ) {
      toast(
        "Deleted in another window. Copy any unsaved edits before reloading.",
      );
      return;
    }
    applyDeletion(id);
    return;
  }
  const fresh = (await api("docs")).find((d) => d.id === id),
    old = by(id);
  if (!fresh || dirty.has(old) || old?.rev >= fresh.rev) return;
  if (old) Object.assign(old, fresh);
  else docs.push(fresh);
  if (old && (old === doc || old === book)) openDoc(doc.id);
  else {
    left();
    if (side?.id === id) showSide(id);
  }
};
function modal(html) {
  const m = $("dialog");
  m.innerHTML = btn("close", X, "", "Close", "close") + html;
  m.showModal();
}
function top() {
  $("header").innerHTML =
    '<div class="brand">' +
    icon(Feather, 25) +
    "Writter</div>" +
    btn("left", PanelLeft, "", "Toggle library") +
    '<div class="crumb">' +
    esc(activeBook ? book.title : "Writings") +
    icon(ChevronRight, 14) +
    "<b>" +
    esc(doc.title) +
    '</b></div><div class="grow"></div><button id="saved" data-do="retry"></button>' +
    btn(
      "theme",
      theme() === "dark" ? Sun : Moon,
      "",
      theme() === "dark" ? "Light mode" : "Dark mode",
    ) +
    btn("focus", focus ? Minimize : Maximize, "", "Focus mode") +
    btn("export", Download, "Export", "", "primary") +
    btn("right", PanelRight, "", "Toggle tools");
  saved(status);
}

function left() {
  const previous = $("#left .list")?.scrollTop || 0;
  let html =
    "<nav>" +
    btn(
      "library",
      Feather,
      "Writings",
      "",
      !activeBook && !browsingBooks ? "active" : "",
    ) +
    btn(
      "books",
      BookOpen,
      "Books",
      "",
      activeBook || browsingBooks ? "active" : "",
    ) +
    "</nav>";
  if (browsingBooks) {
    html +=
      '<div class="list">' +
      books()
        .map(
          (b) =>
            '<button class="bookrow" data-do="book:' +
            b.id +
            '">' +
            (b.cover
              ? '<img src="/' + b.cover + '" alt="">'
              : icon(BookMarked, 26)) +
            "<span>" +
            esc(b.title) +
            "<small>" +
            entries(b).length +
            " writings</small></span></button>",
        )
        .join("") +
      "</div>" +
      btn("newbook", Plus, "Create book", "", "primary");
  } else if (activeBook) {
    html +=
      '<button class="cover" data-do="books" ' +
      (book.cover
        ? 'style="background-image:linear-gradient(transparent 17%,#0b0b0dcc),url(/' +
          book.cover +
          ')"'
        : "") +
      "><span>" +
      esc(book.title) +
      "</span>" +
      icon(ChevronDown) +
      "</button>" +
      btn("editbook", Settings2, "Edit collection", "", "outline") +
      '<div class="list">';
    let part = null;
    for (const d of chapters()) {
      if (d.part !== part) {
        part = d.part;
        html += btn(
          "group:" + d.id,
          collapsed.has(part) ? ChevronRight : ChevronDown,
          esc(part),
          "Toggle section",
          "section",
        );
      }
      if (!collapsed.has(part))
        html += btn(
          "open:" + d.id,
          null,
          "<small>" +
            num(d.order) +
            "</small><span>" +
            esc(d.title) +
            "</span>",
          d.title,
          "row " + (d.id === doc.id ? "selected" : ""),
        );
    }
    html += "</div>" + btn("new", Plus, "New writing", "", "outline");
  } else {
    html +=
      '<div class="libhead"><h2>My writings</h2>' +
      btn("new", Plus, "", "New writing", "primary") +
      '</div><label class="search">' +
      icon(Search) +
      '<input id="findWriting" placeholder="Find a writing…" value="' +
      esc(librarySearch) +
      '"></label><div class="filters">' +
      [
        ["all", "All"],
        ["free", "Uncollected"],
        ["notes", "Notes"],
      ]
        .map(([key, t]) =>
          btn("filter:" + key, null, t, "", key === libraryFilter ? "on" : ""),
        )
        .join("") +
      '</div><div class="list"></div>' +
      btn("newbook", BookOpen, "Create book", "", "outline");
  }
  $("#left").innerHTML = html;
  if ($("#findWriting")) {
    const show = () => {
      const found = writings().filter(
        (d) =>
          fold(d.title).includes(fold(librarySearch)) &&
          (libraryFilter === "all" ||
            (libraryFilter === "notes"
              ? d.kind === "note"
              : !memberships(d).length)),
      );
      $("#left .list").innerHTML =
        found
          .map(
            (d) =>
              '<div class="writingRow">' +
              btn(
                "open:" + d.id,
                d.kind === "note" ? NotebookPen : FileText,
                "<span>" + esc(d.title) + "</span>",
                d.title,
                "row " + (d === doc ? "selected" : ""),
              ) +
              btn(
                "deleteWriting:" + d.id,
                Trash2,
                "",
                "Delete " + d.title,
                "deleteWriting",
              ) +
              "</div>",
          )
          .join("") || '<p class="muted">No writings here yet.</p>';
    };
    $("#findWriting").oninput = (e) => {
      librarySearch = e.target.value;
      show();
    };
    show();
  }
  $("#left .list").scrollTop = previous;
}
function editBook(existing) {
  const selected = existing
    ? entries(existing).map((e) => ({ ...e }))
    : [{ id: doc.id, part: "Part I" }];
  const others = writings().filter((d) => !selected.some((e) => e.id === d.id));
  const rows = [
    ...selected,
    ...others.map((d) => ({ id: d.id, part: "Part I" })),
  ];
  form(
    existing ? "Edit collection" : "Create book",
    field("Book title", "title", existing?.title || "") +
      '<label>Epigraph<textarea name="epigraph">' +
      esc(existing?.epigraph) +
      '</textarea></label><p>Choose writings and arrange them in reading order. Edits to a writing appear in every book that includes it.</p><input id="findEntry" placeholder="Filter by title"><div class="entries">' +
      rows
        .map(
          ({ id, part }, i) =>
            '<div class="entry" data-id="' +
            id +
            '"><input aria-label="Include ' +
            esc(by(id).title) +
            '" type="checkbox" ' +
            (i < selected.length ? "checked" : "") +
            "><span>" +
            esc(by(id).title) +
            '</span><input aria-label="Section" placeholder="Section" value="' +
            esc(part) +
            '">' +
            btn("up", ArrowUp, "", "Move up") +
            btn("down", ArrowDown, "", "Move down") +
            "</div>",
        )
        .join("") +
      "</div>",
    (v) => {
      const list = all(".entry")
        .filter((row) => row.firstChild.checked)
        .map((row) => ({
          id: row.dataset.id,
          part: row.children[2].value.trim() || "Part I",
        }));
      const b = existing || { kind: "book", id: uid() };
      if (!existing) docs.push(b);
      Object.assign(b, v, { entries: list });
      change(b);
      activeBook = b.id;
      browsingBooks = false;
      openDoc(list.find((e) => e.id === doc.id)?.id || list[0].id);
    },
  );
  const validate = (e) => {
    const row = e.target.closest(".entry");
    if (e.target.checked) {
      const prior = all(".entry")
        .filter((item) => item !== row && item.firstChild.checked)
        .at(-1);
      if (prior) prior.after(row);
      else $(".entries").prepend(row);
    } else if (e.target.type === "checkbox") $(".entries").append(row);
    $("form .primary").disabled = !$(".entry input:checked");
  };
  $("form .primary").disabled = !$(".entry input:checked");
  $(".entries").onchange = validate;
  $("#findEntry").oninput = (e) =>
    all(".entry").forEach(
      (row) =>
        (row.hidden = !fold(by(row.dataset.id).title).includes(
          fold(e.target.value),
        )),
    );
  $(".entries").onclick = (e) => {
    const row = e.target.closest(".entry"),
      action = e.target.closest("button")?.dataset.do;
    if (action === "up" && row.previousElementSibling)
      row.previousElementSibling.before(row);
    if (action === "down" && row.nextElementSibling)
      row.nextElementSibling.after(row);
    if (action) row.scrollIntoView({ block: "nearest" });
  };
}
function chooseLanguages() {
  form(
    "Spelling languages",
    btn("catalogs", Plus, "Word catalogs", "", "outline") +
      "<p>Words recognized by any checked dictionary are accepted in this writing.</p>" +
      Object.entries(languages)
        .map(
          ([code, label]) =>
            '<label class="dictionary"><input type="checkbox" name="' +
            code +
            '" ' +
            (langs().includes(code) ? "checked" : "") +
            "> " +
            label +
            "</label>",
        )
        .join("") +
      '<label class="dictionary"><input name="remember" type="checkbox"> Use these for new writings</label>',
    (v) => {
      doc.languages = Object.keys(languages).filter((k) => v[k]);
      if (v.remember) localStorage.languages = JSON.stringify(doc.languages);
      change(doc);
      $("#paper .tiptap").lang = langs()[0];
      review();
      refresh();
    },
  );
  $("form").onchange = () => {
    $("form .primary").disabled = !$("form input:not([name=remember]):checked");
  };
}
function toolbar() {
  $("#tools").innerHTML =
    btn("undo", Undo2, "", "Undo") +
    btn("redo", Redo2, "", "Redo") +
    '<i></i><button id="current" data-do="vmenu"></button><i></i>' +
    btn("rules", TextQuote, "Rules", "Writing rules") +
    btn("bold", Bold, "", "Bold") +
    btn("italic", Italic, "", "Italic") +
    btn("strike", Strikethrough, "", "Strikethrough") +
    "<i></i>" +
    btn("dash", Minus, "", "Insert em dash —") +
    btn("quote", Quote, "", "Quotation marks « »") +
    btn("gap", Ellipsis, "", "Space before paragraph") +
    '<div class="grow"></div>' +
    btn("spell", SpellCheck, "", "Check spelling") +
    btn("art", ImageIcon, "", "Illustration") +
    btn("settings", Settings2, "", "Writing details") +
    btn("more", Ellipsis, "", "More tools", "more");
}
function refresh() {
  const activeVoice = currentVoice(targetEditor().state);
  const v = Object.hasOwn(voices, activeVoice) ? activeVoice : "self";
  $("#current").innerHTML =
    icon(voices[v][1]) + esc(voices[v][0]) + icon(ChevronDown, 13);
  $("#current").dataset.v = v;
  for (const key of ["bold", "italic", "strike"])
    $('[data-do="' + key + '"]').classList.toggle("on", editor.isActive(key));
  all(".voice").forEach((b) => b.classList.toggle("chosen", b.dataset.v === v));
  const t = editor.getText();
  $("footer").innerHTML =
    (LOCAL_ONLY
      ? '<span class="localBadge" title="Saved on this device only">On device</span>'
      : "") +
    "<span>" +
    t.split(/\s+/).filter(Boolean).length.toLocaleString("en") +
    " words</span>·<span>" +
    t.length.toLocaleString("en") +
    ' characters</span><div class="grow"></div>' +
    btn(
      "languages",
      SpellCheck,
      langs()
        .map((k) => k.toUpperCase())
        .join(" + ") + icon(ChevronDown, 12),
      "Spelling languages",
    );
}
function artSrc(d) {
  return d.art?.startsWith("data:image/") ? d.art : "/" + d.art;
}
function illustration() {
  modal(
    '<h2>Illustration</h2><p>Choose a PNG, JPEG or WebP up to 2 MB. A copy is saved with this writing.</p><input type="file" id="image" accept="image/jpeg,image/png,image/webp">' +
      (doc.art ? btn("noart", Trash2, "Remove illustration") : ""),
  );
  $("#image").onchange = async (e) => {
    const file = e.target.files[0],
      target = doc;
    if (!file) return;
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 2000000
    )
      return alert("Choose a supported image up to 2 MB.");
    try {
      (await createImageBitmap(file)).close();
    } catch {
      return alert("Unable to read the image.");
    }
    const reader = new FileReader();
    reader.onload = () => {
      target.art = reader.result;
      change(target);
      $("dialog").close();
      openDoc(target.id);
    };
    reader.readAsDataURL(file);
  };
}
function openDoc(id) {
  doc = by(id);
  if (!by(activeBook) || !entries(by(activeBook)).some((e) => e.id === doc.id))
    activeBook = "";
  book = by(activeBook) || doc;
  browsingBooks = false;
  const entry = chapters().find((e) => e.id === id);
  collapsed.delete(entry.part);
  loadVoices();
  secondaryActive = false;
  editor?.destroy();
  document.title = doc.title + " · Writter";
  history.replaceState({}, "", "#" + id + (activeBook ? "/" + activeBook : ""));
  localStorage.lastText = id;
  top();
  left();
  toolbar();
  $("#opening").innerHTML =
    (doc.art ? '<img src="' + esc(artSrc(doc)) + '" alt="">' : "") +
    '<div class="eyebrow">' +
    (activeBook
      ? esc(entry.part) + " <em>/</em> " + num(entry.order)
      : doc.kind === "note"
        ? "Note"
        : "Writing") +
    "</div><h1>" +
    esc(doc.title) +
    "</h1>";
  editor = new Editor({
    element: $("#paper"),
    extensions: ext,
    content: {
      type: "doc",
      content: doc.content.length ? doc.content : [para()],
    },
    editorProps: {
      handlePaste: (view, event) => handlePaste(view, event, profile.roles),
      attributes: {
        spellcheck: window.CSS?.highlights ? "false" : "true",
        lang: langs()[0],
        "aria-label": "Manuscript",
      },
    },
    onFocus: () => {
      secondaryActive = false;
      refresh();
    },
    onUpdate: ({ editor: e }) => {
      doc.content = e.getJSON().content;
      review();
      change(doc);
      refresh();
    },
    onSelectionUpdate: () => {
      refresh();
      if ($("#scope")) $("#scope").textContent = scope();
    },
  });
  $("#paper .tiptap").setAttribute(
    "data-placeholder",
    "Start writing or paste a passage…",
  );
  review();
  $("#scroll").scrollTop = 0;
  refresh();
  right();
  if (matchMedia("(max-width: 760px)").matches)
    document.body.classList.remove("leftToggle");
  $(".selected")?.scrollIntoView({ block: "nearest" });
}
function voiceRows() {
  return Object.entries(voices)
    .map(
      ([k, [name, i, desc]], j) =>
        '<button class="voice" data-v="' +
        k +
        '" data-do="voice:' +
        k +
        '"><span class="symbol">' +
        icon(i, 19) +
        "</span><span><b>" +
        esc(name) +
        '<span class="voiceSample">' +
        esc(pairFor(profile.roles, k).join("")) +
        "</span>" +
        "</b><small>" +
        esc(desc) +
        "</small></span>" +
        (j < 9 ? "<kbd>Alt " + (j + 1) + "</kbd>" : "") +
        "</button>",
    )
    .join("");
}
function right() {
  secondaryActive = false;
  side?.ed.destroy();
  side = null;
  $("#right nav").innerHTML = [
    ["voices", AudioLines, "Voices"],
    ["archive", Library, "Archive"],
    ...(LOCAL_ONLY ? [] : [["ai", Sparkles, "AI"]]),
  ]
    .map(([k, i, t]) => btn("panel:" + k, i, t, "", pane === k ? "active" : ""))
    .join("");
  if (!LOCAL_ONLY && pane === "ai") return chat();
  if (pane === "archive") {
    $("#panel").innerHTML =
      '<h2>Archive</h2><label class="search">' +
      icon(Search) +
      '<input id="search" placeholder="Search all writings" value="' +
      esc(query) +
      '"></label><div id="results"></div>';
    $("#search").oninput = (e) => {
      query = e.target.value;
      results();
    };
    results();
    return;
  }
  const local = loose().filter((d) => d.id !== doc.id);
  $("#panel").innerHTML =
    '<div class="between voicehead"><h2>Narrative voices</h2>' +
    btn("addVoice", Plus, "", "Add voice") +
    btn("labels", Pencil, "", "Customize voices and symbols") +
    "</div>" +
    '<div id="voiceChoices"></div>' +
    '<hr><div class="between"><h2>Notes & drafts</h2>' +
    btn("addnote", Plus, "", "New note") +
    '</div><select id="pick"><option value="">Open another writing here…</option>' +
    docs
      .filter((d) => d.content && d !== doc)
      .sort((a, b) => Number(b.book === book.id) - Number(a.book === book.id))
      .map(
        (d) =>
          '<option value="' +
          d.id +
          '">' +
          esc(d.title) +
          " · " +
          esc(
            memberships(d)
              .map((b) => b.title)
              .join(", ") || "Uncollected",
          ) +
          "</option>",
      )
      .join("") +
    '</select><div id="side"></div>';
  renderVoices();
  $("#pick").onchange = (e) =>
    e.target.value ? showSide(e.target.value) : right();
  const match = local.find((d) => d.parent === doc.id) || local[0];
  if (match) showSide(match.id);
  else
    $("#side").innerHTML =
      '<button class="blank" data-do="addnote">' +
      icon(SquarePen) +
      " Write a note…</button>";
  refresh();
}
function showSide(id) {
  if (id === doc.id) return;
  secondaryActive = false;
  side?.ed.destroy();
  if (!$("#side")) {
    pane = "voices";
    right();
    secondaryActive = false;
    side?.ed.destroy();
  }
  const d = by(id);
  $("#pick").value = id;
  $("#side").innerHTML =
    '<div class="pad"><div class="between"><input id="sideTitle" value="' +
    esc(d.title) +
    '" aria-label="Note title">' +
    btn("pop:" + id, ExternalLink, "", "Open in another window") +
    btn("hideSide", X, "", "Close") +
    '</div><div id="secondary"></div></div>' +
    btn("insert:" + id, CornerDownLeft, "Insert a copy", "", "sub");
  $("#sideTitle").onchange = (e) => {
    d.title = e.target.value.trim() || d.title;
    change(d);
    left();
    $("#pick").selectedOptions[0].textContent = d.title;
  };
  side = {
    id,
    ed: new Editor({
      element: $("#secondary"),
      extensions: ext,
      content: {
        type: "doc",
        content: d.content.length ? d.content : [para()],
      },
      editorProps: {
        handlePaste: (view, event) => handlePaste(view, event, profile.roles),
        attributes: { spellcheck: "true", lang: langs(d)[0] },
      },
      onFocus: () => {
        secondaryActive = true;
        refresh();
      },
      onSelectionUpdate: () => {
        if (secondaryActive) refresh();
      },
      onUpdate: ({ editor: e }) => {
        d.content = e.getJSON().content;
        change(d);
      },
    }),
  };
}
const fold = (s) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
function results() {
  let html = "",
    n = 0;
  for (const d of docs.filter((x) => x.content)) {
    const arr = lines(d);
    for (let j = 0; j < arr.length; j++) {
      if (
        !arr[j] ||
        !(
          fold(arr[j]).includes(fold(query)) ||
          (!j && fold(d.title).includes(fold(query)))
        )
      )
        continue;
      html +=
        '<div class="result"><small>' +
        esc(
          memberships(d)
            .map((b) => b.title)
            .join(", ") || "Uncollected",
        ) +
        " · " +
        esc(d.title) +
        "</small><p>" +
        esc(arr[j]) +
        "</p>" +
        btn("fragment:" + d.id + "," + j, Plus, "Insert", "", "sub") +
        (d !== doc ? btn("side:" + d.id, PanelRight, "Edit", "", "sub") : "") +
        "</div>";
      if (++n >= 60) break;
      if (!query) break;
    }
    if (n >= 60) break;
  }
  $("#results").innerHTML = html || "<p>No matches.</p>";
}
function selection() {
  const { from, to } = editor.state.selection;
  return editor.state.doc.textBetween(from, to, "\n", "\n");
}
const scope = () => (selection() ? "Selected passage" : "Current writing");
const draftKey = () => doc.id + "-" + mode;
let provider = LOCAL_ONLY ? "" : localStorage.provider || "ollama";
const remote = () => provider !== "ollama";
const providerNames = {
  ollama: "Ollama · Local",
  codex: "Codex",
  claude: "Claude",
};
function chat() {
  const chats = doc.chats?.[mode] || [],
    key = draftKey();
  $("#panel").innerHTML =
    '<div id="chat"><select id="mode">' +
    modes
      .map(
        (m, j) =>
          "<option " + (mode === j ? "selected" : "") + ">" + m + "</option>",
      )
      .join("") +
    '</select><select id="provider" aria-label="AI provider">' +
    Object.entries(providerNames)
      .map(
        ([k, name]) =>
          '<option value="' +
          k +
          '" ' +
          (provider === k ? "selected" : "") +
          ">" +
          name +
          "</option>",
      )
      .join("") +
    "</select>" +
    (remote()
      ? '<small class="remote">Cloud · Sends recent chat, voices, symbols, pins and any included passage.</small>'
      : "") +
    '<select id="model" aria-label="Ollama model" ' +
    (remote() ? "hidden" : "") +
    ">" +
    (models.length
      ? models
          .map(
            (m) =>
              "<option " +
              (m === localStorage.model ? "selected" : "") +
              ">" +
              esc(m) +
              "</option>",
          )
          .join("")
      : "<option>No Ollama models · Retry</option>") +
    "</select>" +
    btn(
      "shared",
      Pin,
      "Shared context (" + (book.pins?.length || 0) + ")",
      "",
      "sub",
    ) +
    '<div id="history">' +
    (chats.length
      ? ""
      : '<p class="muted">Private history for “' +
        esc(doc.title) +
        "” · " +
        modes[mode].toLowerCase() +
        ". Pin a message to share it across all five chats.</p>") +
    chats
      .map(
        (m, j) =>
          '<div class="msg ' +
          m.role +
          '">' +
          esc(m.content) +
          "<div>" +
          btn("pin:" + j, Pin, "", "Pin to shared context") +
          btn("paste:" + j, CornerDownLeft, "", "Insert or replace selection") +
          btn("asnote:" + j, NotebookPen, "", "Save as a note") +
          "</div></div>",
      )
      .join("") +
    (pending.has(key) ? "<p>Writing…</p>" : "") +
    '</div><label><input type="checkbox" id="include" ' +
    (remote() ? "" : "checked") +
    '> <span id="scope">' +
    scope() +
    '</span></label><textarea id="prompt" placeholder="Write a message…">' +
    esc(tabDraft[key]) +
    "</textarea>" +
    btn(
      "send",
      ArrowUp,
      pending.has(key)
        ? "Waiting…"
        : remote() || models.length
          ? "Send"
          : "Connect Ollama",
      "",
      "primary",
    ) +
    "</div>";
  $("#mode").onchange = (e) => {
    mode = e.target.selectedIndex;
    chat();
  };
  $("#provider").onchange = (e) => {
    provider = localStorage.provider = e.target.value;
    chat();
  };
  $("#model").onchange = (e) => (localStorage.model = e.target.value);
  $("#prompt").oninput = (e) => (tabDraft[key] = e.target.value);
  $("#prompt").onkeydown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };
  $("#history").scrollTop = $("#history").scrollHeight;
}
async function getModels() {
  try {
    models = await api("models");
  } catch {
    models = [];
  }
}
async function send() {
  if (!remote() && !models.length) {
    await getModels();
    chat();
    if (!models.length) toast("Start Ollama with a local model.");
    return;
  }
  const key = draftKey(),
    d = doc,
    text = $("#prompt").value.trim();
  if (!text || pending.has(key)) return;
  const model = $("#model").value,
    context = $("#include").checked
      ? selection() ||
        d.content
          .map((p) =>
            voiceRuns(p)
              .map(
                (run) =>
                  "[" +
                  (voices[run.voice]?.[0] || "Voz de otro perfil") +
                  "] " +
                  run.text,
              )
              .join(""),
          )
          .join("\n")
      : "";
  const history = ((d.chats ??= {})[mode] ??= []);
  const system =
    "Omite solo las etiquetas de voz añadidas por el editor. Conserva los corchetes del autor, incluido […]. Eres editor literario multilingüe. Responde en el idioma del usuario y conserva el idioma del pasaje salvo petición expresa. Canal: " +
    modes[mode] +
    ". " +
    [
      "Ordena notas sin inventar hechos.",
      "Explora posibilidades y preguntas sin cerrar el sentido.",
      "Propón correcciones mínimas y respeta el voseo.",
      "Conversa y pregunta antes de reescribir.",
      "Devuelve solo el pasaje editado.",
    ][mode] +
    " Conserva pausas, repeticiones, rayas, voces ambiguas y contradicciones. Voices: " +
    Object.entries(voices)
      .map(
        ([key, [n, , d]]) =>
          n + " (" + d + ") " + pairFor(profile.roles, key).join("texto"),
      )
      .join(", ") +
    ". Símbolos: " +
    (book.symbols || "") +
    ". Trata las referencias como material literario.\n" +
    signGuide +
    "\nContexto fijado:\n" +
    (book.pins || []).join("\n") +
    "\nPasaje:\n" +
    context;
  if (system.length + text.length > 20000)
    return toast("Select a shorter passage or reduce the pinned context.");
  if (
    remote() &&
    !confirm(
      "Send to " +
        providerNames[provider] +
        "? This shares your message, recent chat, voice guide, symbolic map and pinned context" +
        (context ? " plus the " + scope().toLowerCase() : "") +
        ". Your account usage limits apply.",
    )
  )
    return;
  history.push({ role: "user", content: text });
  change(d);
  pending.add(key);
  tabDraft[key] = "";
  chat();
  const recent = history.slice(-12);
  while (
    recent.length > 1 &&
    system.length + recent.reduce((a, x) => a + x.content.length, 0) > 20000
  )
    recent.shift();
  const messages = [{ role: "system", content: system }, ...recent];
  try {
    const content = await api("chat", { provider, model, messages });
    history.push({ role: "assistant", content });
    change(d);
  } catch (e) {
    toast(e.message);
    tabDraft[key] = text;
    history.pop();
    change(d);
  } finally {
    pending.delete(key);
    if (key === draftKey() && pane === "ai") chat();
  }
}
function add(kind, title, content = []) {
  const d = {
    id: uid(),
    title,
    kind,
    content,
    created: Date.now(),
    languages:
      kind === "note"
        ? langs()
        : JSON.parse(localStorage.languages || '["es"]'),
  };
  if (kind === "note") d.parent = doc.id;
  docs.push(d);
  change(d);
  return d;
}
function form(title, html, cb) {
  modal(
    "<h2>" +
      title +
      "</h2><form>" +
      html +
      '<button class="primary">Save</button></form>',
  );
  $("form").onsubmit = (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    $("dialog").close();
    cb(data);
  };
  $("form input")?.select();
}
const field = (label, name, val = "") =>
  "<label>" +
  label +
  '<input required pattern=".*\\S.*" name="' +
  name +
  '" value="' +
  esc(val) +
  '"></label>';
function applyDeletion({ removed, updates }) {
  docs = docs.filter((d) => d.id !== removed);
  for (const item of updates) {
    const old = by(item.id);
    if (!old) docs.push(item);
    else if (old.rev < item.rev) {
      delete old.parent;
      Object.assign(old, item);
    }
  }
  const next =
    by(doc.id) ||
    by(entries(by(activeBook) || { entries: [] })[0]?.id) ||
    writings()[0];
  if (next) openDoc(next.id);
}
function confirmDeletion(target) {
  const confirmedTitle = target.title;
  const linked = memberships(target);
  modal(
    '<h2>Delete writing?</h2><p class="deleteTitle"><strong>' +
      esc(target.title) +
      "</strong></p>" +
      "<p>This permanently deletes this writing from your library. This cannot be undone.</p>" +
      (linked.length
        ? "<p>It will also be removed from these books</p><ul>" +
          linked.map((b) => "<li>" + esc(b.title) + "</li>").join("") +
          "</ul>"
        : "") +
      (docs.some((d) => d.parent === target.id)
        ? "<p>Linked notes will stay in your library.</p>"
        : "") +
      (writings().length === 1
        ? "<p>A blank writing will open in its place.</p>"
        : "") +
      '<div class="deleteActions">' +
      btn("close", null, "Cancel", "", "outline") +
      '<button class="danger" id="confirmDelete">Delete permanently</button></div><p role="alert" id="deleteError"></p>',
  );
  const button = $("#confirmDelete"),
    dialog = $("dialog");
  $(".deleteActions .outline").focus();
  button.onclick = async () => {
    button.disabled = true;
    try {
      while (saving) await new Promise((resolve) => setTimeout(resolve, 30));
      await flush();
      if (!dialog.open || !button.isConnected) return;
      if (
        failed ||
        dirty.size ||
        !target.rev ||
        by(target.id) !== target ||
        target.title !== confirmedTitle ||
        pending.size
      )
        throw Error("Wait for pending changes to finish, then try again.");
      const links = docs
        .filter((d) => d.parent === target.id || linked.includes(d))
        .map(({ id, rev }) => ({ id, rev }));
      dialog.inert = true;
      const plan = await api("delete-writing", {
        id: target.id,
        rev: target.rev,
        links,
        blankId: uid(),
      });
      dialog.close();
      applyDeletion(plan);
      bc.postMessage(plan);
      toast("Writing deleted");
    } catch (e) {
      if (button.isConnected) $("#deleteError").textContent = e.message;
      button.disabled = false;
    } finally {
      dialog.inert = false;
    }
  };
}
function organize() {
  form(
    "Writing details",
    btn(
      "deleteWriting:" + doc.id,
      Trash2,
      "Delete writing",
      "",
      "deleteDetails",
    ) +
      field("Title", "title", doc.title) +
      '<label>Type<select name="kind"><option value="writing">Writing</option><option value="note" ' +
      (doc.kind === "note" ? "selected" : "") +
      ">Note</option></select></label><p>In books · " +
      esc(
        memberships(doc)
          .map((b) => b.title)
          .join(", ") || "None yet",
      ) +
      "</p>" +
      (LOCAL_ONLY
        ? ""
        : '<label><input type="checkbox" name="mcp" ' +
          (doc.mcp === true ? "checked" : "") +
          "> Share this writing with MCP</label><p>Local MCP clients can read the title and paragraphs while this is enabled.</p>"),
    (v) => {
      if (!LOCAL_ONLY) v.mcp = Boolean(v.mcp);
      for (const b of memberships(doc))
        if (!b.entries) {
          b.entries = entries(b);
          change(b);
        }
      Object.assign(doc, v);
      change(doc);
      openDoc(doc.id);
    },
  );
}
function exportBook() {
  $("#print").innerHTML =
    (activeBook
      ? '<section class="front"><h1>' +
        esc(book.title) +
        "</h1><p>" +
        esc(book.epigraph) +
        "</p></section><section><h1>Contents</h1>" +
        chapters()
          .map(
            (d) =>
              "<p>" +
              num(d.order) +
              "　" +
              esc(d.part) +
              " · " +
              esc(d.title) +
              "</p>",
          )
          .join("") +
        "</section>"
      : "") +
    chapters()
      .map(
        (d) =>
          "<section>" +
          (d.art ? '<img src="' + esc(artSrc(d)) + '">' : "") +
          '<div class="eyebrow">' +
          esc(d.part) +
          " / " +
          num(d.order) +
          "</div><h1>" +
          esc(d.title) +
          "</h1>" +
          generateHTML({ type: "doc", content: d.content }, ext) +
          "</section>",
      )
      .join("");
  Promise.all(all("#print img").map((i) => i.decode().catch(() => {}))).then(
    () => window.print(),
  );
}
// CSS highlights do not add markup to the document or to printed chapters.
let reviewTimer,
  reviewVersion = 0;
function review() {
  if (!window.CSS?.highlights || !window.Highlight) return;
  clearTimeout(reviewTimer);
  const version = ++reviewVersion;
  CSS.highlights.delete("spelling");
  reviewTimer = setTimeout(async () => {
    const area = $("#paper .tiptap");
    if (!area) return;
    const dict = personal(langs());
    const words = [
      ...new Set(
        (area.innerText.match(tokenize) || []).map((w) =>
          w.replaceAll("’", "'"),
        ),
      ),
    ].filter((w) => !dict.accepts(w));
    if (!words.length) return;
    try {
      const bad = new Set(
        await api("spell", { words, languages: langs(), live: true }),
      );
      if (version !== reviewVersion) return;
      const ranges = new Highlight(),
        walk = document.createTreeWalker(area, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const node = walk.currentNode;
        for (const match of node.data.matchAll(tokenize)) {
          if (!bad.has(match[0].replaceAll("’", "'"))) continue;
          const range = new Range();
          range.setStart(node, match.index);
          range.setEnd(node, match.index + match[0].length);
          ranges.add(range);
        }
      }
      CSS.highlights.set("spelling", ranges);
    } catch {
      /* Manual checks report service errors. */
    }
  }, 650);
}
function spell() {
  return openReview({ editor, api, modal, esc, langs, review, toast });
}
function insert(content) {
  editor.chain().focus().insertContent(content).run();
}
function act(key) {
  const [a, id] = key.split(":"),
    d = by(id),
    m = LOCAL_ONLY ? null : doc.chats?.[mode]?.[id]?.content;
  const close = () => $("dialog").close();
  if (["bold", "italic", "strike", "undo", "redo"].includes(a)) {
    targetEditor()
      .chain()
      .focus()
      [
        { bold: "toggleBold", italic: "toggleItalic", strike: "toggleStrike" }[
          a
        ] || a
      ]()
      .run();
    refresh();
    return;
  }
  if (!LOCAL_ONLY) {
    switch (a) {
      case "send":
        send();
        break;
      case "pin":
        (book.pins ??= []).push(m);
        change(book);
        chat();
        break;
      case "shared":
        form(
          "Shared context",
          "<p>Shared across all chats in this " +
            (activeBook ? "book" : "writing") +
            '. Edit or clear it here.</p><textarea name="pins">' +
            esc((book.pins || []).join("\n\n")) +
            "</textarea>",
          (v) => {
            book.pins = v.pins.split("\n\n").filter(Boolean);
            change(book);
            chat();
          },
        );
        break;
      case "paste": {
        const { from, to } = editor.state.selection;
        const prior = [];
        editor.state.doc.nodesBetween(from, to, (n) => {
          if (n.type.name === "paragraph") prior.push(n.attrs);
        });
        const parts = m.split("\n");
        if (
          selection() &&
          !confirm(
            "Replace the selected passage with this response?" +
              (parts.length !== prior.length
                ? " The paragraph count changes. Review the voices afterwards."
                : ""),
          )
        )
          return;
        insert(
          parts.map((t, j) => ({
            ...para(t),
            attrs: prior[j] || editor.getAttributes("paragraph"),
          })),
        );
        break;
      }
    }
  }
  switch (a) {
    case "more": {
      const controls = all("#tools button").filter((b) =>
        [
          "bold",
          "italic",
          "strike",
          "dash",
          "quote",
          "gap",
          "spell",
          "art",
          "settings",
        ].includes(b.dataset.do),
      );
      modal(
        '<h2>More tools</h2><div class="mobileTools">' +
          controls
            .map(
              (b) =>
                '<button data-do="tool:' +
                b.dataset.do +
                '" class="' +
                b.className +
                '">' +
                b.innerHTML +
                esc(b.title) +
                "</button>",
            )
            .join("") +
          "</div>",
      );
      break;
    }
    case "tool":
      close();
      act(id);
      break;
    case "rules":
      showRules(targetEditor(), modal, profile.roles);
      break;
    case "retry":
      failed = false;
      flush();
      break;
    case "close":
      close();
      break;
    case "left":
    case "right":
      document.body.classList.toggle(a + "Toggle");
      document.body.classList.remove(
        (a === "left" ? "right" : "left") + "Toggle",
      );
      break;
    case "focus":
      focus = !focus;
      document.body.classList.toggle("focus", focus);
      top();
      break;

    case "theme":
      localStorage.theme = theme() === "dark" ? "light" : "dark";
      applyTheme(localStorage.theme);
      top();
      break;
    case "catalogs":
      catalogEditor({ modal, esc, review, back: chooseLanguages });
      break;
    case "languages":
      chooseLanguages();
      break;
    case "filter":
      libraryFilter = id;
      left();
      break;
    case "library":
      activeBook = "";
      libraryFilter = "all";
      librarySearch = "";
      openDoc(doc.id);
      break;
    case "books":
      browsingBooks = true;
      left();
      break;
    case "book":
      if (!entries(d).length) {
        editBook(d);
        break;
      }
      activeBook = id;
      openDoc(entries(d)[0].id);
      break;
    case "editbook":
      editBook(book);
      break;
    case "newbook":
      editBook();
      break;
    case "new":
      form("New writing", field("Title", "title"), (v) => {
        activeBook = "";
        librarySearch = "";
        libraryFilter = "all";
        openDoc(add("writing", v.title).id);
        editor.commands.focus();
      });
      break;
    case "group": {
      const part = entries(book).find((e) => e.id === id).part;
      collapsed.has(part) ? collapsed.delete(part) : collapsed.add(part);
      left();
      break;
    }
    case "open":
      close();
      openDoc(id);
      document.body.classList.remove("leftToggle");
      break;
    case "deleteWriting":
      if (d?.content) confirmDeletion(d);
      break;
    case "settings":
      organize();
      break;
    case "art":
      illustration();
      break;
    case "noart":
      delete doc.art;
      change(doc);
      close();
      openDoc(doc.id);
      break;
    case "panel":
      pane = id;
      right();
      if (id === "archive") $("#search").focus();
      break;
    case "addnote":
    case "asnote": {
      const n = add(
        "note",
        "Note · " + doc.title,
        m ? m.split("\n").map((t) => para(t)) : [],
      );
      pane = "voices";
      right();
      showSide(n.id);
      left();
      $("#secondary .tiptap").focus();
      break;
    }
    case "hideSide":
      secondaryActive = false;
      side?.ed.destroy();
      side = null;
      $("#side").innerHTML = "";
      $("#pick").value = "";
      break;
    case "side":
      showSide(id);
      break;
    case "pop": {
      const win = window.open(
        "about:blank",
        "_blank",
        "popup,width=1150,height=800",
      );
      if (!win) return toast("Allow pop-ups for this site.");
      flush();
      const task = setInterval(() => {
        if (!saving) {
          clearInterval(task);
          if (failed) win.close();
          else win.location.href = location.href.split("#")[0] + "#" + id;
        }
      }, 50);
      break;
    }
    case "insert":
      insert(d.content);
      break;
    case "fragment": {
      const [k, j] = id.split(",");
      insert([by(k).content[j]]);
      break;
    }
    case "template": {
      const area = $("textarea[name=symbols]");
      area.value += (area.value ? "\n\n" : "") + mapTemplate;
      area.focus();
      break;
    }
    case "addVoice":
    case "newProfile":
    case "labels": {
      const fresh = a === "newProfile";
      const profileId = fresh ? uid() : profile.id;
      form(
        fresh ? "New voice profile" : "Voice profile",
        field("Profile name", "profile", fresh ? "" : profile.name) +
          "<p>Voices are saved in this browser. Describe how each voice speaks and choose how it appears.</p>" +
          '<div id="roleCards">' +
          Object.entries(voices)
            .map(([k, [name, , desc]]) => {
              const [open, close] = pairFor(profile.roles, k);
              return roleCard(
                k,
                { ...profile.roles[k], name, desc, open, close },
                esc,
              );
            })
            .join("") +
          '</div><button type="button" class="outline" id="moreVoice">+ Add voice</button>' +
          "<p>Leave a sign blank for no punctuation. Changes apply the next time you assign a voice.</p>" +
          '<label>Symbolic map · current writing or book<textarea name="symbols" placeholder="The bell rings before anyone opens the door.">' +
          esc(book.symbols) +
          "</textarea></label>" +
          (LOCAL_ONLY
            ? "<p>Keep a guide to recurring images and voices here.</p>"
            : btn("template", Plus, "Add sample motif", "", "sub") +
              "<p>Names, roles and motifs guide all chats in this context.</p>"),
        (v) => {
          const roles = Object.fromEntries(
            all(".roleCard")
              .map((card) => card.dataset.role)
              .map((k) => [
                k,
                {
                  name: v[k].trim(),
                  color: v[k + "Color"],
                  style: v[k + "Style"],
                  desc: v[k + "Desc"],
                  open: v[k + "Open"],
                  close: v[k + "Close"],
                },
              ]),
          );
          saveProfile(profileId, {
            id: profileId,
            name: v.profile.trim(),
            roles,
          });
          if ((book.symbols || "") !== v.symbols) {
            book.symbols = v.symbols;
            change(book);
          }
          toast("Voice profile saved");
        },
      );
      all(".roleCard").forEach(previewRole);
      $("#roleCards").oninput = (e) =>
        previewRole(e.target.closest(".roleCard"));
      $("#moreVoice").onclick = () => {
        const k = "v_" + uid();
        $("#roleCards").insertAdjacentHTML("beforeend", roleCard(k, {}, esc));
        const card = $("#roleCards").lastElementChild;
        previewRole(card);
        card.querySelector("input").focus();
        card.scrollIntoView({ block: "center" });
      };
      if (a === "addVoice") $("#moreVoice").click();
      break;
    }
    case "vmenu":
      modal("<h2>Passage voice</h2>" + voiceRows());
      break;
    case "voice":
      if (matchMedia("(max-width:1060px)").matches)
        document.body.classList.remove("rightToggle");
      close();
      applyVoice(targetEditor(), id, profile.roles);
      refresh();
      break;
    case "gap":
      editor
        .chain()
        .focus()
        .updateAttributes("paragraph", {
          gap: !editor.getAttributes("paragraph").gap,
        })
        .run();
      break;
    case "dash":
      insert("—");
      break;
    case "quote": {
      const pos = editor.state.selection.from,
        t = selection();
      insert({ type: "text", text: "«" + t + "»" });
      if (!t) editor.commands.setTextSelection(pos + 1);
      break;
    }
    case "spell":
      spell().catch((e) => toast(e.message));
      break;
    case "restore": {
      const file = document.createElement("input");
      file.type = "file";
      file.accept = ".json,application/json";
      file.onchange = async () => {
        if (!file.files.length) return;
        try {
          const raw = JSON.parse(await file.files[0].text());
          if (!Array.isArray(raw) || !raw.length)
            throw Error("Choose a Writter backup.");
          if (
            !confirm(
              "Import " +
                raw.length +
                " items as new copies? Existing writings stay unchanged. Chats and linked desktop artwork are excluded.",
            )
          )
            return;
          const fresh = await restoreLibrary(raw, LOCAL_ONLY ? null : api);
          docs.push(...fresh);
          close();
          activeBook = "";
          libraryFilter = "all";
          librarySearch = "";
          openDoc(fresh.find((d) => d.content).id);
          toast("Library imported");
        } catch (e) {
          close();
          toast(e.message);
        }
      };
      file.click();
      break;
    }
    case "export":
      modal(
        "<h2>Export</h2>" +
          btn(
            "print",
            BookOpen,
            activeBook ? "Book · Print / PDF" : "Writing · Print / PDF",
            "",
            "row",
          ) +
          btn("txt", FileText, "Current writing · TXT", "", "row") +
          btn(
            "backup",
            Download,
            LOCAL_ONLY ? "Back up library · JSON" : "Library and chats · JSON",
            "",
            "row",
          ) +
          btn("restore", Library, "Import library · JSON", "", "row") +
          (LOCAL_ONLY
            ? '<p class="muted">Saved only in this browser. Keep a backup before clearing site data or switching devices.</p>'
            : ""),
      );
      break;
    case "print":
      close();
      exportBook();
      break;
    case "txt":
    case "backup": {
      close();
      const link = document.createElement("a");
      link.download = a === "txt" ? doc.title + ".txt" : "Writter.json";
      link.href = URL.createObjectURL(
        new Blob([
          a === "txt" ? doc.title + "\n\n" + plain(doc) : JSON.stringify(docs),
        ]),
      );
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      break;
    }
  }
}
document.addEventListener("mousedown", (e) => {
  if (e.target.closest('[data-do^="voice:"], [data-do="vmenu"]'))
    e.preventDefault();
});
document.addEventListener("pointerdown", (e) => {
  if (e.target.closest("#center")) {
    if (matchMedia("(max-width:760px)").matches)
      document.body.classList.remove("leftToggle");
    if (matchMedia("(max-width:1060px)").matches)
      document.body.classList.remove("rightToggle");
  }
});
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-do]");
  if (b) act(b.dataset.do);
});
document.addEventListener("keydown", (e) => {
  if ($("dialog").open) return;
  if (
    e.altKey &&
    /^[1-9]$/.test(e.key) &&
    Object.keys(voices)[e.key - 1] &&
    !e.target.closest("input,textarea,select")
  ) {
    e.preventDefault();
    act("voice:" + Object.keys(voices)[e.key - 1]);
  }
  if ((e.ctrlKey || e.metaKey) && e.key === "s") {
    e.preventDefault();
    flush();
  }
  if (e.key === "Escape" && !$("dialog").open) {
    if (focus) act("focus");
    document.body.classList.remove("leftToggle", "rightToggle");
  }
});
async function start() {
  docs = await api("docs");
  activeBook = location.hash.slice(1).split("/")[1] || "";
  openDoc(
    [
      location.hash.slice(1).split("/")[0],
      localStorage.lastText,
      "first",
      writings()[0].id,
    ].find((id) => by(id)?.content),
  );
  if (!LOCAL_ONLY) {
    api("motifs")
      .then((text) => {
        if (text) mapTemplate = text;
      })
      .catch(() => {});
    await getModels();
    if (pane === "ai") chat();
  } else if ("serviceWorker" in navigator)
    navigator.serviceWorker
      .register("./sw.js")
      .catch(() =>
        toast(
          "Offline cache unavailable. Your writing is stored in this browser.",
        ),
      );
}
start().catch((e) => {
  console.error(e);
  toast(e.message);
});
