// Every function takes the signed-in user's id and only touches that user's rows.
import { and, desc, eq, sql } from "drizzle-orm";
import { nextScore } from "../quiz/weight";
import { normalizeTerm } from "../text";
import { DEFAULT_PREFERENCES, type Preferences, type QuizType, type Word } from "../types";
import type { WordInput } from "../validation";
import type { Db } from "./client";
import { lookupEvents, reviewEvents, userPreferences, words } from "./schema";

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
