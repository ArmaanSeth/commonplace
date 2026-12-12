export const MIN_SCORE = -3;
export const MAX_SCORE = 5;

export type WeightInput = {
  score: number;
  lookupsSinceCorrect: number;
  lastReviewedAt: Date | string | null;
  createdAt: Date | string;
};

export const nextScore = (score: number, correct: boolean) =>
  Math.min(MAX_SCORE, Math.max(MIN_SCORE, score + (correct ? 1 : -1)));

/** Relative chance of a word being picked for a quiz. */
export function weight(word: WeightInput, now = new Date()) {
  const since = new Date(word.lastReviewedAt ?? word.createdAt);
  const days = Math.max(0, (now.getTime() - since.getTime()) / 86_400_000);
  const recency = Math.min(1 + days / 7, 3);
  const lookups = 1 + 0.25 * Math.min(word.lookupsSinceCorrect, 4);
  return 2 ** -word.score * recency * lookups;
}

/** Weighted random order without repeats (Efraimidis–Spirakis). */
export function weightedOrder<T>(items: T[], weightOf: (item: T) => number, random = Math.random): T[] {
  return items
    .map((item) => ({ item, key: Math.log(1 - random()) / weightOf(item) }))
    .sort((a, b) => b.key - a.key)
    .map(({ item }) => item);
}
