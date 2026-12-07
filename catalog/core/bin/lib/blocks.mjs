// Managed blocks: the only part of a user-owned file Bittergourd writes.
// Everything outside the markers belongs to the user and survives every re-run.

export const BEGIN = "<!-- gourd:begin -->";
export const END = "<!-- gourd:end -->";

export function upsertBlock(existing, body) {
  const block = `${BEGIN}\n${body.trim()}\n${END}`;
  if (existing === null || existing === undefined || existing.trim() === "") return `${block}\n`;
  const start = existing.indexOf(BEGIN);
  const end = existing.indexOf(END);
  if (start !== -1 && end > start) {
    return existing.slice(0, start) + block + existing.slice(end + END.length);
  }
  // No block yet: put ours first so agents read it before anything else.
  return `${block}\n\n${existing}`;
}

export function readBlock(text) {
  if (!text) return null;
  const start = text.indexOf(BEGIN);
  const end = text.indexOf(END);
  if (start === -1 || end < start) return null;
  return text.slice(start + BEGIN.length, end).trim();
}

// The file without gourd's block: the text that belongs to the user.
export function stripBlock(text) {
  if (!text) return "";
  const start = text.indexOf(BEGIN);
  const end = text.indexOf(END);
  if (start === -1 || end < start) return text;
  return text.slice(0, start) + text.slice(end + END.length);
}
