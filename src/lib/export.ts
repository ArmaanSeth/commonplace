import type { Word } from "./types";

// Cells starting with these characters can run as formulas in spreadsheet apps.
const cell = (value: string | number) => {
  const text = String(value).replace(/^(?=[=+\-@\t\r])/, "'");
  return `"${text.replace(/"/g, '""')}"`;
};

export function toCsv(words: Word[]) {
  const rows = words.flatMap((word) =>
    word.meanings.map((m) => [word.term, m.partOfSpeech, m.definition, m.examples.join(" | "), word.source ?? "", word.lookupCount]),
  );
  return [["word", "part of speech", "meaning", "examples", "source", "lookups"], ...rows]
    .map((row) => row.map(cell).join(","))
    .join("\r\n");
}
