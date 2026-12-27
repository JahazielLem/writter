export const validVoice = (key) =>
  typeof key === "string" &&
  /^(?:self|dialog|inner|echo|v_[a-z0-9_-]+)$/.test(key);
export function voiceRuns(paragraph) {
  const runs = [];
  for (const part of paragraph.content || []) {
    const voice =
      part.marks?.find((m) => m.type === "voiceSpan")?.attrs?.voice ||
      paragraph.attrs?.voice ||
      "self";
    const text = part.text ?? "\n";
    if (runs.at(-1)?.voice === voice) runs.at(-1).text += text;
    else runs.push({ voice, text });
  }
  return runs;
}
