import { describe, expect, it } from "vitest";
import { DAILY_COUNT, dailyWord } from "@/lib/daily";
import { containsTerm } from "@/lib/text";
import { wordInput } from "@/lib/validation";

const all = Array.from({ length: DAILY_COUNT }, (_, i) => dailyWord(new Date(2026, 0, 1 + i)));

describe("word of the day", () => {
  it("does not repeat until the whole list has been shown", () => {
    expect(new Set(all.map((word) => word.term)).size).toBe(DAILY_COUNT);
  });

  it("holds for the whole of a local day", () => {
    expect(dailyWord(new Date(2026, 11, 12, 0, 1))).toEqual(dailyWord(new Date(2026, 11, 12, 23, 59)));
  });

  it("can be saved, and used to fill a blank", () => {
    for (const { term, meaning } of all) {
      expect(wordInput.safeParse({ term, meanings: [meaning] }).success, term).toBe(true);
      expect(containsTerm(meaning.examples[0], term), term).toBe(true);
    }
  });
});
