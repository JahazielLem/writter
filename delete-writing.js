// The caller applies this plan inside a single storage transaction.
export function planDeletion(records, { id, rev, links, blankId }) {
  const target = records.find((d) => d.id === id);
  if (!target?.content || !rev || target.rev !== rev) return null;
  const updates = [];
  for (const d of records) {
    if (d.id === id) continue;
    const inBook = d.kind === "book" && d.entries?.some((e) => e.id === id);
    if (!inBook && d.parent !== id) continue;
    if (!links.some((link) => link.id === d.id && link.rev === d.rev))
      return null;
    const copy = { ...d, rev: d.rev + 1 };
    if (inBook) copy.entries = d.entries.filter((e) => e.id !== id);
    if (copy.parent === id) delete copy.parent;
    updates.push(copy);
  }
  // Keep a usable editor after the last writing is removed.
  if (!records.some((d) => d.content && d.id !== id)) {
    if (!blankId || records.some((d) => d.id === blankId)) return null;
    updates.push({
      id: blankId,
      kind: "writing",
      title: "Untitled",
      content: [],
      rev: 1,
    });
  }
  return { removed: id, updates };
}
