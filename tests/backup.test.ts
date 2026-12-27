import { describe, expect, it } from "vitest";
import { parseBackup } from "@/lib/backup";
import { toCsv } from "@/lib/export";
import type { Word } from "@/lib/types";

const base = { id: "x", score: 0, lookupCount: 3, lookupsSinceCorrect: 0, correctCount: 0, wrongCount: 0, lastReviewedAt: null, createdAt: "2026-01-01" };
const words: Word[] = [
  {
    ...base,
    term: "lucid",
    source: "Middlemarch",
    meanings: [
      { partOfSpeech: "adjective", definition: 'Clear, "easily" understood, sane', examples: ["A lucid account.", "She was lucid, then quiet."] },
      { partOfSpeech: "noun", definition: "=A lucid dream", examples: [] },
    ],
  },
  { ...base, term: "wane", source: null, meanings: [{ partOfSpeech: "verb", definition: "To decrease\nslowly", examples: [] }] },
];

const expected = [
  { term: "lucid", source: "Middlemarch", meanings: words[0].meanings, related: [] },
  { term: "wane", source: null, meanings: words[1].meanings, related: [] },
];

describe("restoring a backup", () => {
  it("reads the app's own CSV back exactly", () => {
    expect(parseBackup(`\uFEFF${toCsv(words)}`)).toEqual(expected);
  });

  it("reads the app's own JSON back, with related words", () => {
    const json = JSON.stringify(words.map((w, i) => ({ ...w, related: i ? [] : [{ term: "wane", kind: "opposite" }, { term: "x", kind: "bogus" }] })));
    const [lucid, wane] = parseBackup(json);
    expect(lucid).toEqual({ ...expected[0], related: [{ term: "wane", kind: "opposite" }] });
    expect(wane).toEqual(expected[1]);
  });

  it("refuses other files", () => {
    for (const text of ["", "hello\nworld", "{}", "[1, 2]", "name,email\nasha,a@x"]) expect(() => parseBackup(text)).toThrow(/backup/);
  });
});
