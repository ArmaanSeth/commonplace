import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createEmbeddedDb, type Db } from "@/lib/db/client";
import { reviewEvents, user, words } from "@/lib/db/schema";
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

describe("links", () => {
  it("link a user's own words once, in either order", async () => {
    const big = await store.createWord(db, "asha", input("big"));
    const large = await store.createWord(db, "asha", input("large"));
    const small = await store.createWord(db, "asha", input("small"));
    expect(await store.linkWords(db, "asha", big.id, large.id, "similar")).toBe(true);
    expect(await store.linkWords(db, "asha", large.id, big.id, "opposite")).toBe(true);
    expect(await store.linkWords(db, "asha", big.id, small.id, "opposite")).toBe(true);
    expect(await store.linkWords(db, "asha", big.id, big.id, "similar")).toBe(false);
    const links = await store.listLinks(db, "asha");
    expect(links).toHaveLength(2);
    expect(links.find((l) => [l.a, l.b].includes(large.id))?.kind).toBe("opposite");
  });

  it("keep users apart and go with a deleted word", async () => {
    const mine = await store.createWord(db, "asha", input("tiny"));
    const theirs = await store.createWord(db, "ben", input("huge"));
    const other = await store.createWord(db, "ben", input("vast"));
    expect(await store.linkWords(db, "asha", mine.id, theirs.id, "opposite")).toBe(false);
    expect(await store.linkWords(db, "asha", theirs.id, other.id, "similar")).toBe(false);
    await store.linkWords(db, "ben", theirs.id, other.id, "similar");
    expect(await store.unlinkWords(db, "asha", theirs.id, other.id)).toBe(false);
    await store.deleteWord(db, "ben", other.id);
    expect(await store.listLinks(db, "ben")).toEqual([]);
  });
});

describe("automatic links", () => {
  it("link words the dictionary relates, either way round, and leave removed links removed", async () => {
    const make = (term: string) => store.createWord(db, "ben", input(term));
    const [glad, joyful, sad] = await Promise.all([make("glad"), make("joyful"), make("sad")]);
    // Before "content" is saved, "glad" already lists it.
    expect(await store.saveRelations(db, "ben", glad.id, { similar: ["Joyful", "content"], opposite: ["sad", "content"] })).toBe(2);
    const content = await make("content");
    expect(await store.saveRelations(db, "ben", content.id, { similar: [], opposite: [] })).toBe(0);
    expect(await store.saveRelations(db, "ben", sad.id, { similar: ["unhappy"], opposite: ["glad", "joyful"] })).toBe(1);

    const kinds = async () =>
      Object.fromEntries((await store.listLinks(db, "ben")).map((l) => [[l.a, l.b].sort().join(), l.kind]));
    const key = (a: { id: string }, b: { id: string }) => [a.id, b.id].sort().join();
    expect(await kinds()).toMatchObject({ [key(glad, joyful)]: "similar", [key(glad, sad)]: "opposite", [key(sad, joyful)]: "opposite" });
    // Listed as both similar and opposite: not linked.
    expect((await kinds())[key(glad, content)]).toBeUndefined();

    await store.unlinkWords(db, "ben", glad.id, joyful.id);
    await store.saveRelations(db, "ben", glad.id, { similar: ["joyful"], opposite: [] });
    expect((await kinds())[key(glad, joyful)]).toBeUndefined();
    expect((await store.listUnchecked(db, "ben")).map((w) => w.term)).not.toContain("glad");
    // Words checked with older sources are checked again.
    await db.update(words).set({ related: { similar: [], opposite: [] } }).where(eq(words.id, glad.id));
    expect((await store.listUnchecked(db, "ben")).map((w) => w.term)).toContain("glad");
  });
});
