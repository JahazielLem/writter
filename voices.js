import { validVoice } from "./voice-runs.js";
import { Mark } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { TextSelection } from "@tiptap/pm/state";

export const signs = {
  self: ["", ""],
  inner: ["—", ""],
  dialog: ["—", ""],
  echo: ["«", "»"],
};
export function pairFor(labels, voice) {
  const [open, close] = signs[voice] ?? ["", ""];
  return [labels?.[voice]?.open ?? open, labels?.[voice]?.close ?? close];
}

// Keep the paragraph's role for old documents. Only the selected text needs
// an override when a stanza contains several speakers.
export const VoiceSpan = Mark.create({
  name: "voiceSpan",
  inclusive: false,
  addAttributes() {
    return {
      voice: {
        default: "self",
        parseHTML: (el) =>
          validVoice(el.dataset.voice) ? el.dataset.voice : "self",
        renderHTML: (a) => ({ "data-voice": a.voice }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "span[data-voice]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", HTMLAttributes, 0];
  },
});
// Signs are actual text. A separate mark records which characters the editor
// inserted so a later change of role doesn't strip the author's punctuation.
export const VoiceSign = Mark.create({
  name: "voiceSign",
  inclusive: false,
  keepOnSplit: false,
  addAttributes() {
    return {
      edge: {
        default: "open",
        parseHTML: (el) => (el.dataset.edge === "close" ? "close" : "open"),
        renderHTML: (a) => ({ "data-edge": a.edge }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "span[data-edge]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", HTMLAttributes, 0];
  },
});
export function currentVoice(state) {
  const { $from, empty } = state.selection;
  const next = $from.nodeAfter,
    prev = $from.nodeBefore;
  const node = next?.isText ? next : empty && prev?.isText ? prev : null;
  return (
    node?.marks.find((m) => m.type.name === "voiceSpan")?.attrs.voice ||
    $from.parent.attrs.voice ||
    "self"
  );
}

// A hard break consumes one ProseMirror position, even though textContent
// omits it. A selection ends just before "to", including at stanza boundaries.
export function lineRanges(doc, from, to) {
  const ranges = [];
  const cursor = from === to;
  doc.nodesBetween(from, to, (p, pos) => {
    if (p.type.name !== "paragraph") return;
    const first = pos + 1,
      last = first + p.content.size;
    let start = first;
    const line = (end) => {
      if (
        cursor
          ? start <= from && from <= end
          : from < end && to > start && end > start
      ) {
        const a = cursor ? start : Math.max(from, start),
          b = cursor ? end : Math.min(to, end);
        const raw = doc.textBetween(a, b);
        const left = a + raw.length - raw.trimStart().length;
        const right = b - (raw.length - raw.trimEnd().length);
        if (right > left || (cursor && a === b))
          ranges.push({
            start,
            end,
            from: left,
            to: right,
            pos,
            paragraph: p,
            whole:
              start === first &&
              end === last &&
              doc.textBetween(start, left).trim() === "" &&
              doc.textBetween(right, end).trim() === "",
          });
      }
      start = end + 1;
    };
    p.forEach((child, offset) => {
      if (child.type.name === "hardBreak") line(first + offset);
    });
    line(last);
    return false;
  });
  return ranges;
}

export function setRole(tr, range, voice) {
  const { from, to, whole, pos, paragraph } = range;
  const type = tr.doc.type.schema.marks.voiceSpan;
  if (whole && paragraph.attrs.voice !== voice)
    tr.setNodeMarkup(pos, null, { ...paragraph.attrs, voice });
  if (from === to) return;
  tr.removeMark(from, to, type);
  if (!whole && paragraph.attrs.voice !== voice)
    tr.addMark(from, to, type.create({ voice }));
}

function edgeText(node, edge) {
  return node?.isText &&
    node.marks.some((m) => m.type.name === "voiceSign" && m.attrs.edge === edge)
    ? node.text
    : "";
}
function symbols(doc, range, open, close, voice) {
  let { from, to, start, end } = range;
  // Re-selecting the words between two generated signs also addresses the signs.
  const before = doc.resolve(from).nodeBefore,
    after = doc.resolve(to).nodeAfter;
  from -= edgeText(before, "open").length;
  to += edgeText(after, "close").length;
  // A double click on a word often excludes its leading hyphen.
  const pre = doc.textBetween(start, from);
  if (
    open &&
    /^[ \t]*(?:--?|–|—)[ \t]*$/u.test(pre) &&
    !edgeText(before, "open")
  )
    from = start + pre.length - pre.trimStart().length;
  const text = doc.textBetween(from, to);
  const oldOpen = edgeText(doc.resolve(from).nodeAfter, "open");
  const oldClose = edgeText(doc.resolve(to).nodeBefore, "close");
  let head = oldOpen.length,
    tail = oldClose.length;
  if (!head && !tail && voice !== "self") {
    const dash = text.match(/^(?:--?|–|—)[ \t]*(?=[\p{L}¿¡«“"]|$)/u);
    const wrap = [
      ["«", "»"],
      ["“", "”"],
      ["‹", "›"],
      ["<", ">"],
      ['"', '"'],
    ].find(
      ([l, r]) =>
        text.length >= l.length + r.length &&
        text.startsWith(l) &&
        text.endsWith(r),
    );
    if (open && text.startsWith(open) && open.length > 1) head = open.length;
    else if (dash && open) head = dash[0].length;
    else if (wrap && open && close) {
      head = wrap[0].length;
      tail = wrap[1].length;
    } else {
      if (open && text.startsWith(open)) head = open.length;
      if (close && text.endsWith(close)) tail = close.length;
    }
  }
  // Do not double a matching sign the user left just outside the selection.
  if (!head && open && doc.textBetween(start, from).endsWith(open)) open = "";
  if (
    !tail &&
    close &&
    text.endsWith(close) &&
    text.length >= head + close.length
  )
    tail = close.length;
  if (!tail && close && doc.textBetween(to, end).startsWith(close)) close = "";
  return { from, to, open, close, head, tail };
}

export function applyVoice(editor, voice, labels) {
  if (!validVoice(voice)) return;
  const { state, view } = editor;
  const { doc, selection, schema } = state;
  const ranges = lineRanges(doc, selection.from, selection.to);
  if (!ranges.length) return;
  const tr = closeHistory(state.tr);
  const [prefix, suffix] = pairFor(labels, voice);
  let cursor = selection.head,
    first,
    last;
  for (const range of ranges.reverse()) {
    const { open, close, head, tail, from, to } = symbols(
      doc,
      range,
      prefix,
      suffix,
      voice,
    );
    if (head + tail > to - from) continue;
    const put = (a, b, text, edge) => {
      if (text)
        tr.replaceWith(
          a,
          b,
          schema.text(text, [schema.marks.voiceSign.create({ edge })]),
        );
      else if (b > a) tr.delete(a, b);
    };
    put(to - tail, to, close, "close");
    put(from, from + head, open, "open");
    const end = to + open.length + close.length - head - tail;
    setRole(tr, { ...range, from, to: end }, voice);
    first = from;
    last ??= to;
    if (selection.empty)
      cursor = Math.max(
        from + open.length,
        Math.min(end - close.length, selection.head + open.length - head),
      );
  }
  if (first === undefined) return;
  if (selection.empty) {
    tr.setSelection(TextSelection.create(tr.doc, cursor));
    const marks = selection.$from
      .marks()
      .filter((m) => !["voiceSign", "voiceSpan"].includes(m.type.name));
    if (tr.doc.resolve(cursor).parent.attrs.voice !== voice)
      marks.push(schema.marks.voiceSpan.create({ voice }));
    tr.setStoredMarks(marks);
  } else {
    const a = tr.mapping.map(first, -1),
      b = tr.mapping.map(last, 1);
    tr.setSelection(
      TextSelection.create(
        tr.doc,
        ...(selection.anchor > selection.head ? [b, a] : [a, b]),
      ),
    );
  }
  if (!tr.doc.eq(doc)) {
    view.dispatch(tr.scrollIntoView());
    view.dispatch(closeHistory(view.state.tr));
  }
  view.focus();
}
