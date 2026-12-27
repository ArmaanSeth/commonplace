// Every function takes the signed-in user's id and only touches that user's rows.
import { and, desc, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { nextScore } from "../quiz/weight";
import { normalizeTerm } from "../text";
import { DEFAULT_PREFERENCES, type Link, type LinkKind, type Preferences, type QuizType, type Relations, RELATIONS_VERSION, type Word } from "../types";
import type { WordInput } from "../validation";
import type { Db } from "./client";
import { lookupEvents, reviewEvents, userPreferences, wordLinks, words } from "./schema";

export class DuplicateWordError extends Error {
  constructor(readonly existingId: string) {
    super("You've already saved this word");
  }
}

type Row = typeof words.$inferSelect;

const toWord = (row: Row): Word => ({
  id: row.id,
  term: row.term,
  meanings: row.meanings,
  source: row.source,
  score: row.score,
  lookupCount: row.lookupCount,
  lookupsSinceCorrect: row.lookupsSinceCorrect,
  correctCount: row.correctCount,
  wrongCount: row.wrongCount,
  lastReviewedAt: row.lastReviewedAt?.toISOString() ?? null,
  createdAt: row.createdAt.toISOString(),
});

const own = (userId: string, id: string) => and(eq(words.id, id), eq(words.userId, userId));

export async function listWords(db: Db, userId: string) {
  const rows = await db.select().from(words).where(eq(words.userId, userId)).orderBy(desc(words.createdAt));
  return rows.map(toWord);
}

export async function getWord(db: Db, userId: string, id: string) {
  const [row] = await db.select().from(words).where(own(userId, id));
  return row ? toWord(row) : null;
}

async function findByTerm(db: Db, userId: string, termNormalized: string) {
  const [row] = await db
    .select({ id: words.id })
    .from(words)
    .where(and(eq(words.userId, userId), eq(words.termNormalized, termNormalized)));
  return row?.id;
}

export async function createWord(db: Db, userId: string, input: WordInput) {
  const termNormalized = normalizeTerm(input.term);
  const [row] = await db
    .insert(words)
    .values({ ...input, userId, term: termNormalized, termNormalized })
    .onConflictDoNothing({ target: [words.userId, words.termNormalized] })
    .returning();
  if (!row) throw new DuplicateWordError((await findByTerm(db, userId, termNormalized))!);
  return toWord(row);
}

export async function updateWord(db: Db, userId: string, id: string, input: WordInput) {
  const termNormalized = normalizeTerm(input.term);
  const existing = await findByTerm(db, userId, termNormalized);
  if (existing && existing !== id) throw new DuplicateWordError(existing);
  const [row] = await db
    .update(words)
    .set({ ...input, term: termNormalized, termNormalized, updatedAt: new Date() })
    .where(own(userId, id))
    .returning();
  return row ? toWord(row) : null;
}

/** Attaches example sentences to the first meaning of a word that has none. */
export async function addExamples(db: Db, userId: string, id: string, examples: string[]) {
  const word = await getWord(db, userId, id);
  if (!word) return null;
  const [first, ...rest] = word.meanings;
  const meanings = [{ ...first, examples }, ...rest];
  await db.update(words).set({ meanings, updatedAt: new Date() }).where(own(userId, id));
  return { ...word, meanings };
}

export async function deleteWord(db: Db, userId: string, id: string) {
  const rows = await db.delete(words).where(own(userId, id)).returning({ id: words.id });
  return rows.length > 0;
}

export async function recordLookup(db: Db, userId: string, id: string) {
  const rows = await db
    .update(words)
    .set({
      lookupCount: sql`${words.lookupCount} + 1`,
      lookupsSinceCorrect: sql`${words.lookupsSinceCorrect} + 1`,
    })
    .where(own(userId, id))
    .returning({ id: words.id });
  if (!rows.length) return false;
  await db.insert(lookupEvents).values({ userId, wordId: id });
  return true;
}

export async function recordAnswer(db: Db, userId: string, id: string, mode: QuizType, correct: boolean) {
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(words).where(own(userId, id)).for("update");
    if (!row) return null;
    const [updated] = await tx
      .update(words)
      .set({
        score: nextScore(row.score, correct),
        correctCount: row.correctCount + (correct ? 1 : 0),
        wrongCount: row.wrongCount + (correct ? 0 : 1),
        lookupsSinceCorrect: correct ? 0 : row.lookupsSinceCorrect,
        lastReviewedAt: new Date(),
      })
      .where(own(userId, id))
      .returning();
    await tx.insert(reviewEvents).values({ userId, wordId: id, mode, correct });
    return toWord(updated);
  });
}

export async function getPreferences(db: Db, userId: string): Promise<Preferences> {
  const [row] = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId));
  return row ? { quizTypes: row.quizTypes, questionCount: row.questionCount } : DEFAULT_PREFERENCES;
}

export async function savePreferences(db: Db, userId: string, preferences: Preferences) {
  await db
    .insert(userPreferences)
    .values({ userId, ...preferences })
    .onConflictDoUpdate({ target: userPreferences.userId, set: { ...preferences, updatedAt: new Date() } });
}

// --- Links ---------------------------------------------------------------

/** Every word's id, spelling and first meaning, for pages that only need to name words. */
export async function listTerms(db: Db, userId: string) {
  return db
    .select({ id: words.id, term: words.term, meaning: sql<string | null>`${words.meanings}->0->>'definition'` })
    .from(words)
    .where(eq(words.userId, userId));
}

export async function listLinks(db: Db, userId: string): Promise<Link[]> {
  const rows = await db.select().from(wordLinks).where(and(eq(wordLinks.userId, userId), eq(wordLinks.hidden, false)));
  return rows.map((row) => ({ a: row.wordA, b: row.wordB, kind: row.kind }));
}

const pair = (one: string, two: string) => (one < two ? [one, two] : [two, one]);

/** Links two of the user's words, or changes the kind of an existing link. False if either word isn't theirs. */
export async function linkWords(db: Db, userId: string, one: string, two: string, kind: LinkKind) {
  if (one === two) return false;
  const owned = await db
    .select({ id: words.id })
    .from(words)
    .where(and(eq(words.userId, userId), inArray(words.id, [one, two])));
  if (owned.length !== 2) return false;
  const [wordA, wordB] = pair(one, two);
  await db
    .insert(wordLinks)
    .values({ userId, wordA, wordB, kind })
    .onConflictDoUpdate({ target: [wordLinks.userId, wordLinks.wordA, wordLinks.wordB], set: { kind, hidden: false } });
  return true;
}

export async function unlinkWords(db: Db, userId: string, one: string, two: string) {
  const [wordA, wordB] = pair(one, two);
  const rows = await db
    .update(wordLinks)
    .set({ hidden: true })
    .where(and(eq(wordLinks.userId, userId), eq(wordLinks.wordA, wordA), eq(wordLinks.wordB, wordB), eq(wordLinks.hidden, false)))
    .returning({ id: wordLinks.id });
  return rows.length > 0;
}

/** Words whose relations haven't been fetched yet, or were fetched from older sources. */
export async function listUnchecked(db: Db, userId: string) {
  return db
    .select({ id: words.id, term: words.term })
    .from(words)
    .where(
      and(
        eq(words.userId, userId),
        or(isNull(words.relatedCheckedAt), sql`coalesce((${words.related}->>'version')::int, 1) < ${RELATIONS_VERSION}`),
      ),
    )
    .orderBy(desc(words.createdAt))
    .limit(1000);
}

/**
 * Stores a word's dictionary relations and links it to the user's words that match, in both
 * directions: words it lists, and earlier words that list it. Never overrides a link the person
 * made or removed. Returns the number of new links, or null if the word isn't theirs.
 */
export async function saveRelations(db: Db, userId: string, id: string, relations: Relations) {
  const clean = (list: string[]) => [...new Set(list.map(normalizeTerm).filter(Boolean))];
  let similar = clean(relations.similar);
  let opposite = clean(relations.opposite);
  // A word the dictionary lists both ways says nothing reliable.
  const both = new Set(similar.filter((t) => opposite.includes(t)));
  similar = similar.filter((t) => !both.has(t));
  opposite = opposite.filter((t) => !both.has(t));

  const [row] = await db
    .update(words)
    .set({ related: { similar, opposite, version: RELATIONS_VERSION }, relatedCheckedAt: new Date() })
    .where(own(userId, id))
    .returning({ term: words.termNormalized });
  if (!row) return null;

  const mine = and(eq(words.userId, userId), ne(words.id, id));
  const forward = similar.length + opposite.length
    ? await db.select({ id: words.id, term: words.termNormalized }).from(words).where(and(mine, inArray(words.termNormalized, [...similar, ...opposite])))
    : [];
  const listing = (kind: LinkKind) =>
    db.select({ id: words.id }).from(words).where(and(mine, sql`jsonb_exists(${words.related}->${kind}, ${row.term})`));
  const [backSimilar, backOpposite] = await Promise.all([listing("similar"), listing("opposite")]);

  const kindOf = new Map<string, LinkKind>();
  for (const w of forward) kindOf.set(w.id, similar.includes(w.term) ? "similar" : "opposite");
  for (const w of backSimilar) if (!kindOf.has(w.id)) kindOf.set(w.id, "similar");
  for (const w of backOpposite) if (!kindOf.has(w.id)) kindOf.set(w.id, "opposite");
  if (!kindOf.size) return 0;

  const added = await db
    .insert(wordLinks)
    .values([...kindOf].map(([other, kind]) => {
      const [wordA, wordB] = pair(id, other);
      return { userId, wordA, wordB, kind };
    }))
    .onConflictDoNothing({ target: [wordLinks.userId, wordLinks.wordA, wordLinks.wordB] })
    .returning({ id: wordLinks.id });
  return added.length;
}
