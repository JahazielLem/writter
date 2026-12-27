import { planDeletion } from "./delete-writing.js";
import { validVoice } from "./voice-runs.js";
import { exampleLibrary } from "./example.js";
const scope = new URL(".", location.href).pathname;
let connection;
function database() {
  return (connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("writter:" + scope, 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore("writings", {
        keyPath: "id",
      });
      for (const d of exampleLibrary()) store.add({ ...d, rev: 1 });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }));
}
let worker,
  serial = 0;
const jobs = new Map();
function spelling(path, data) {
  if (!worker) {
    worker = new Worker("./spelling.js", { type: "module" });
    worker.onmessage = ({ data: { id, value, error } }) => {
      const task = jobs.get(id);
      jobs.delete(id);
      if (error) task.reject(Error(error));
      else task.resolve(value);
    };
    worker.onerror = () => {
      for (const task of jobs.values())
        task.reject(Error("Could not start the dictionary worker."));
      jobs.clear();
      worker.terminate();
      worker = null;
    };
  }
  return new Promise((resolve, reject) => {
    const id = ++serial;
    jobs.set(id, { resolve, reject });
    worker.postMessage({ id, path, data });
  });
}
export async function localAPI(path, data) {
  if (path === "spell" || path === "suggest") return spelling(path, data);
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(
      "writings",
      path === "docs" ? "readonly" : "readwrite",
    );
    const store = tx.objectStore("writings");
    let result;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () =>
      reject(
        tx.error ||
          Error(
            "The writing changed in another tab. Export your edits and reload.",
          ),
      );
    if (path === "docs") {
      const r = store.getAll();
      r.onsuccess = () => {
        result = r.result;
      };
    } else if (path === "delete-writing") {
      const r = store.getAll();
      r.onsuccess = () => {
        result = planDeletion(r.result, data);
        if (!result) return tx.abort();
        store.delete(result.removed);
        for (const d of result.updates) store.put(d);
      };
    } else if (path === "save") {
      const copy = structuredClone(data);
      const r = store.get(copy.id);
      r.onsuccess = () => {
        if (r.result?.rev !== copy.rev) return tx.abort();
        result = (copy.rev || 0) + 1;
        store.put({ ...copy, rev: result });
      };
    } else tx.abort();
  });
}
// Restore as independent copies. Never reuse untrusted IDs, markup or revision numbers.
export async function restoreLibrary(raw, desktopAPI) {
  if (!Array.isArray(raw) || !raw.length)
    throw Error("Choose a Writter JSON backup.");
  const ids = new Map(raw.map((d) => [d.id, crypto.randomUUID()]));
  const items = new Set(
    raw.filter((x) => Array.isArray(x.content)).map((d) => d.id),
  );
  if (!items.size || ids.size !== raw.length) throw Error("Invalid backup.");
  const str = (x) => (typeof x === "string" ? x : "");
  const roles = ["self", "dialog", "inner", "echo"];
  const records = raw.map((d) => {
    const copy = {
      id: ids.get(d.id),
      title: str(d.title) || "Untitled",
      rev: 1,
      symbols: str(d.symbols),
      created: Date.now(),
    };
    if (d.labels)
      copy.labels = Object.fromEntries(
        roles.map((k) => [
          k,
          { name: str(d.labels[k]?.name), desc: str(d.labels[k]?.desc) },
        ]),
      );
    if (d.kind === "book") {
      const index =
        d.entries ||
        raw
          .filter((x) => x.book === d.id && x.kind === "chapter")
          .sort((a, b) => a.order - b.order);
      const entries = index
        .filter((e) => items.has(e.id))
        .map((e) => ({ id: ids.get(e.id), part: str(e.part) || "Part I" }));
      if (index.length && !entries.length) throw Error("Missing book entries.");
      return { ...copy, kind: "book", entries, epigraph: str(d.epigraph) };
    }
    copy.kind = d.kind === "note" ? "note" : "writing";
    if (ids.has(d.parent)) copy.parent = ids.get(d.parent);
    if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(str(d.art)))
      copy.art = d.art;
    if (
      Array.isArray(d.languages) &&
      d.languages.length &&
      d.languages.every((k) => ["es", "en", "de", "fr", "it", "pt"].includes(k))
    )
      copy.languages = d.languages;
    copy.content = d.content.map((p) => {
      if (p.type !== "paragraph") throw Error("Unexpected paragraph format.");
      const attrs = {
        voice: validVoice(p.attrs?.voice) ? p.attrs.voice : "self",
        gap: Boolean(p.attrs?.gap),
      };
      const content = (p.content || []).map((t) => {
        if (t.type === "hardBreak") return { type: "hardBreak" };
        if (t.type !== "text" || !str(t.text))
          throw Error("Unexpected text format.");
        return {
          type: "text",
          text: t.text,
          marks: (t.marks || []).flatMap((m) => {
            if (m.type === "voiceSpan" && validVoice(m.attrs?.voice))
              return [{ type: m.type, attrs: { voice: m.attrs.voice } }];
            if (
              m.type === "voiceSign" &&
              ["open", "close"].includes(m.attrs?.edge) &&
              t.text.length <= 8
            )
              return [{ type: m.type, attrs: { edge: m.attrs.edge } }];
            return ["bold", "italic", "strike", "underline", "code"].includes(
              m.type,
            )
              ? [{ type: m.type }]
              : [];
          }),
        };
      });
      return { type: "paragraph", attrs, content };
    });
    return copy;
  });
  if (desktopAPI) {
    await desktopAPI("import", records);
    return records;
  }
  const db = await database();
  await new Promise((resolve, reject) => {
    const tx = db.transaction("writings", "readwrite");
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error || Error("Import failed."));
    const store = tx.objectStore("writings");
    for (const d of records) store.add(d);
  });
  return records;
}
