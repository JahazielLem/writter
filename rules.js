import { lineRanges, setRole, pairFor, signs } from "./voices.js";
import { closeHistory } from "@tiptap/pm/history";
import { Slice, Fragment } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";

const storageKey = "writter:rules:" + new URL(".", location.href).pathname;
const defaults = {
  auto: false,
  dash: true,
  spacing: true,
  ellipsis: true,
  quotes: "angles",
  voice: false,
};
let rules = {
  ...defaults,
  ...JSON.parse(localStorage.getItem(storageKey) || "{}"),
};

export function normalizeLine(line, options, atStart = true) {
  let text = line;
  if (options.dash && atStart)
    text = text.replace(
      /^([ \t]*)(?:-{1,2}[ \t]*|–[ \t]*|—[ \t]+)(?=[\p{L}¿¡«“"])/u,
      "$1—",
    );
  if (options.ellipsis) text = text.replace(/(?<!\.)\.{3}(?!\.)/gu, "…");
  if (options.quotes !== "keep") {
    const [left, right] = options.quotes === "angles" ? ["«", "»"] : ["“", "”"];
    text = text.replace(
      /"([^"\n]+)"|“([^”\n]+)”|«([^»\n]+)»/gu,
      (_, a, b, c) => left + (a ?? b ?? c).trim() + right,
    );
  }
  if (options.spacing)
    text = text
      .replace(/([^\s])[ \t]+(?=[.,;:!?…])/gu, "$1")
      .replace(/([¿¡])[ \t]+/gu, "$1")
      .replace(/(\S)[ \t]{2,}(?=\S)/gu, "$1 ");
  return text;
}
function voiceFor(text, voice, options, roles) {
  if (!options.voice || voice !== "self") return voice;
  const line = text.trim().replace(/[.,!?…]+$/u, "");
  const matches = [];
  for (const key of new Set([...Object.keys(signs), ...Object.keys(roles)])) {
    if (key === "self") continue;
    const [open, close] = pairFor(roles, key);
    if (!open && !close) continue;
    if (
      line.startsWith(open) &&
      (line.endsWith(close) ||
        (["echo", "v_cita"].includes(key) &&
          line.includes(close, open.length + 1))) &&
      line.length > open.length + close.length
    ) {
      matches.push({ key, size: open.length + close.length });
    }
  }
  const longest = Math.max(...matches.map((m) => m.size));
  const best = matches.filter((m) => m.size === longest).map((m) => m.key);
  if (best.length === 1) return best[0];
  // Keep the conventional readings for plain pasted text without italic styling.
  return best.find((k) => k === "dialog" || k === "echo") || voice;
}
// Build one transaction for the preview and the actual edit. Work backwards
// so replacements in one marked span never shift positions in earlier spans.
function formatted(state, options, roles) {
  const { doc, selection } = state;
  const from = selection.empty ? 0 : selection.from,
    to = selection.empty ? doc.content.size : selection.to;
  const changes = [];
  for (const range of lineRanges(doc, from, to)) {
    if (
      !options.voice ||
      range.paragraph.attrs.voice !== "self" ||
      doc.textBetween(range.start, range.from).trim() ||
      doc.textBetween(range.to, range.end).trim()
    )
      continue;
    if (doc.rangeHasMark(range.from, range.to, state.schema.marks.voiceSpan))
      continue;
    const line = normalizeLine(doc.textBetween(range.from, range.to), options);
    const role = voiceFor(line, "self", options, roles);
    if (role !== "self")
      changes.push((tr) =>
        setRole(
          tr,
          {
            ...range,
            from: tr.mapping.map(range.from, -1),
            to: tr.mapping.map(range.to, 1),
            pos: tr.mapping.map(range.pos, -1),
          },
          role,
        ),
      );
  }
  doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isText || node.marks.some((m) => m.type.name === "voiceSign"))
      return;
    const start = Math.max(from, pos),
      end = Math.min(to, pos + node.nodeSize);
    const before = node.text.slice(start - pos, end - pos);
    const after = normalizeLine(
      before,
      options,
      doc.resolve(start).parentOffset === 0 ||
        doc.resolve(start).nodeBefore?.type.name === "hardBreak",
    );
    if (before !== after)
      changes.push((tr) =>
        tr.replaceWith(start, end, state.schema.text(after, node.marks)),
      );
  });
  const tr = closeHistory(state.tr);
  for (const apply of changes.reverse()) apply(tr);
  if (!selection.empty)
    tr.setSelection(
      TextSelection.create(
        tr.doc,
        tr.mapping.map(from, -1),
        tr.mapping.map(to, 1),
      ),
    );
  return tr;
}
export function handlePaste(view, event, roles) {
  const clip = event.clipboardData;
  if (
    !rules.auto ||
    !clip ||
    clip.getData("text/html").includes("data-pm-slice")
  )
    return false;
  const raw = clip.getData("text/plain");
  if (!raw) return false;
  event.preventDefault();
  const { state } = view,
    { schema, selection } = state;
  const { $from, $to } = selection;
  const whole =
    $from.parentOffset === 0 && $to.parentOffset === $to.parent.content.size;
  const nodes = raw
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line, j) => {
      const text = normalizeLine(
        line,
        rules,
        j > 0 || $from.parentOffset === 0,
      );
      const base = j === 0 ? $from.parent.attrs.voice || "self" : "self";
      const voice = voiceFor(text, base, rules, roles);
      return schema.nodes.paragraph.create(
        { voice, gap: !j && $from.parent.attrs.gap },
        text ? schema.text(text) : null,
      );
    });
  const tr = closeHistory(state.tr);
  if (whole) {
    const start = $from.depth ? $from.before() : 0;
    tr.replaceWith(
      start,
      $to.depth ? $to.after() : state.doc.content.size,
      nodes,
    );
    tr.setSelection(
      TextSelection.near(
        tr.doc.resolve(start + Fragment.from(nodes).size - 1),
        -1,
      ),
    );
  } else tr.replaceSelection(new Slice(Fragment.from(nodes), 1, 1));
  view.dispatch(tr.setMeta("paste", true).scrollIntoView());
  return true;
}
export function showRules(editor, modal, roles) {
  const state = editor.state;
  const sample = '- ¿ Me escuchas ?...\n" A veces ",  dijo.';
  const check = (key, label) =>
    '<label class="rule"><input type="checkbox" name="' +
    key +
    '" ' +
    (rules[key] ? "checked" : "") +
    ">" +
    label +
    "</label>";
  modal(
    '<h2>Writing rules</h2><div id="rules">' +
      check("auto", "Autoformat external pastes") +
      "<small>Uses plain text when enabled. Line breaks and blank lines stay in place. Internal copies keep their styling.</small>" +
      check("dash", "Dialogue dashes  ·  - Hello → —Hello") +
      check("ellipsis", "Ellipses  ·  ... → …") +
      check("spacing", "Clean spaces around punctuation") +
      check("voice", "Detect voices from the active profile’s signs") +
      '<label class="rule">Quotes<select name="quotes"><option value="angles">«Guillemets»</option><option value="curly">“Curly quotes”</option><option value="keep">Keep original</option></select></label>' +
      '<div class="eyebrow" id="previewTitle"></div><div id="preview"></div>' +
      '<div class="ruleActions"><button id="saveRules" class="outline">Save rules</button><button class="primary" id="applyRules">Format ' +
      (state.selection.empty ? "writing" : "selection") +
      "</button></div></div>",
  );
  const panel = document.querySelector("#rules");
  panel.querySelector("select").value = rules.quotes;
  const read = () =>
    Object.fromEntries(
      [...panel.querySelectorAll("input,select")].map((i) => [
        i.name,
        i.type === "checkbox" ? i.checked : i.value,
      ]),
    );
  const preview = () => {
    const opts = read(),
      tr = formatted(state, opts, roles),
      sel = tr.selection;
    panel.querySelector("#previewTitle").textContent = state.doc.textContent
      ? "Preview"
      : "Example";
    panel.querySelector("#preview").textContent = state.doc.textContent
      ? tr.doc
          .textBetween(
            sel.empty ? 0 : sel.from,
            sel.empty ? tr.doc.content.size : sel.to,
            "\n",
            "\n",
          )
          .slice(0, 2000)
      : sample
          .split("\n")
          .map((t) => normalizeLine(t, opts))
          .join("\n");
    panel.querySelector("#applyRules").disabled = !tr.docChanged;
  };
  panel.onchange = preview;
  preview();
  const save = () => {
    rules = read();
    localStorage.setItem(storageKey, JSON.stringify(rules));
    panel.closest("dialog").close();
  };
  panel.querySelector("#saveRules").onclick = save;
  panel.querySelector("#applyRules").onclick = () => {
    save();
    if (editor.isDestroyed || editor.state.doc !== state.doc) return;
    editor.view.dispatch(formatted(state, rules, roles));
    editor.view.focus();
  };
}
