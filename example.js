// A fresh copy for each new library. Existing libraries are never reseeded.
export const motifGuide =
  "The brass bell usually means a customer has arrived. When the bakery is empty, listen for what else could ring it.";
export function exampleLibrary() {
  const paragraph = (voice, text, gap = false) => ({
    type: "paragraph",
    attrs: { voice, gap },
    content: [{ type: "text", text }],
  });
  const writing = (id, title, content) => ({
    id,
    title,
    content,
    languages: ["en"],
    kind: "writing",
    symbols: motifGuide,
  });
  return [
    writing("first", "The Brass Bell", [
      paragraph(
        "self",
        "At four in the morning, the bell above the bakery door rang. I had the only key in my pocket.",
      ),
      paragraph(
        "inner",
        "Check the back door before you wake the whole street.",
        true,
      ),
      paragraph(
        "self",
        "I put down the tray. A white line ran through the flour on the counter, straight as a ruler.",
      ),
      paragraph("dialog", "—Did you leave the window open?", true),
      paragraph(
        "self",
        "Pip shook his head. He was holding a spool of red thread.",
      ),
      paragraph(
        "echo",
        "«Tie a bell to anything you can’t afford to lose.»",
        true,
      ),
      paragraph(
        "self",
        "That was the first thing our old baker had taught us. I followed the thread down the leg of the table.",
      ),
      paragraph(
        "self",
        "Under the oven, a mouse was trying to pull an entire bun through a hole the size of a plum.",
        true,
      ),
    ]),
    writing("second", "A Smaller Batch", [
      paragraph(
        "self",
        "The next morning Pip cut a circle of dough with the cap of the vanilla bottle.",
      ),
      paragraph("dialog", "—That won’t feed anybody.", true),
      paragraph("inner", "Anybody who pays, I meant."),
      paragraph(
        "self",
        "Pip set the tiny bun by the hole. This time he left the thread off.",
        true,
      ),
      paragraph(
        "self",
        "We were halfway through the first tray when the bell rang twice.",
      ),
    ]),
    {
      ...writing("draft", "Why twice?", [
        paragraph(
          "self",
          "Try reading the last line without explaining the second ring. What changes if a customer walks in?",
        ),
      ]),
      kind: "note",
      parent: "first",
    },
    {
      id: "bakery",
      kind: "book",
      title: "The Night Bakery",
      epigraph: "Two mornings before opening time.",
      symbols: motifGuide,
      entries: [
        { id: "first", part: "Before dawn" },
        { id: "second", part: "The next morning" },
      ],
    },
  ];
}
