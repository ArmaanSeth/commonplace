import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createEmbeddedDb, type Db } from "@/lib/db/client";
import { reviewEvents, user } from "@/lib/db/schema";
import * as store from "@/lib/db/words";
import { toCsv } from "@/lib/export";
import { wordInput } from "@/lib/validation";

let db: Db;

const input = (term: string) => wordInput.parse({ term, meanings: [{ definition: `meaning of ${term}` }] });

beforeAll(async () => {
  db = await createEmbeddedDb();
  await db.insert(user).values(["asha", "ben"].map((id) => ({ id, name: id, email: `${id}@example.test` })));
});

describe("words", () => {
  it("rejects a duplicate for the same user only", async () => {
    const first = await store.createWord(db, "asha", input("Laconic"));
    await expect(store.createWord(db, "asha", input("  laconic "))).rejects.toMatchObject({ existingId: first.id });
    await expect(store.createWord(db, "ben", input("laconic"))).resolves.toBeTruthy();
  });

  it("keeps one user away from another's words", async () => {
    const word = await store.createWord(db, "asha", input("frugal"));
    expect(await store.getWord(db, "ben", word.id)).toBeNull();
    expect(await store.updateWord(db, "ben", word.id, input("changed"))).toBeNull();
    expect(await store.deleteWord(db, "ben", word.id)).toBe(false);
    expect(await store.recordLookup(db, "ben", word.id)).toBe(false);
    expect(await store.recordAnswer(db, "ben", word.id, "type-meaning", true)).toBeNull();
    expect((await store.listWords(db, "ben")).map((w) => w.term)).not.toContain("frugal");
    expect(await store.getWord(db, "asha", word.id)).toMatchObject({ term: "frugal", lookupCount: 0, score: 0 });
  });

  it("counts lookups and updates the score from answers", async () => {
    const word = await store.createWord(db, "asha", input("ephemeral"));
    await store.recordLookup(db, "asha", word.id);
    await store.recordLookup(db, "asha", word.id);
    const wrong = await store.recordAnswer(db, "asha", word.id, "word-to-meaning", false);
    expect(wrong).toMatchObject({ score: -1, wrongCount: 1, lookupsSinceCorrect: 2 });
    const right = await store.recordAnswer(db, "asha", word.id, "word-to-meaning", true);
    expect(right).toMatchObject({ score: 0, correctCount: 1, lookupsSinceCorrect: 0, lookupCount: 2 });
    expect(await db.select().from(reviewEvents).where(eq(reviewEvents.wordId, word.id))).toHaveLength(2);
    expect(await store.deleteWord(db, "asha", word.id)).toBe(true);
  });

  it("stores words in lowercase", async () => {
    const word = await store.createWord(db, "asha", input("  SerenDipity "));
    expect(word.term).toBe("serendipity");
    expect((await store.updateWord(db, "asha", word.id, input("Zephyr")))!.term).toBe("zephyr");
  });

  it("remembers quiz preferences per user", async () => {
    await store.savePreferences(db, "asha", { quizTypes: ["fill-blank"], questionCount: 5 });
    await store.savePreferences(db, "asha", { quizTypes: ["type-meaning"], questionCount: 20 });
    expect(await store.getPreferences(db, "asha")).toEqual({ quizTypes: ["type-meaning"], questionCount: 20 });
    expect((await store.getPreferences(db, "ben")).questionCount).toBe(10);
  });

  it("escapes spreadsheet formulas in the CSV export", async () => {
    await store.createWord(db, "ben", input('=HYPERLINK("x")'));
    expect(toCsv(await store.listWords(db, "ben"))).toContain('"\'=hyperlink(""x"")"');
  });
});
