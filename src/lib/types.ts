export type Meaning = {
  partOfSpeech: string;
  definition: string;
  examples: string[];
};

export const QUIZ_TYPES = ["word-to-meaning", "meaning-to-word", "fill-blank", "type-meaning"] as const;
export type QuizType = (typeof QUIZ_TYPES)[number];

/** A saved word as sent to the browser. */
export type Word = {
  id: string;
  term: string;
  meanings: Meaning[];
  source: string | null;
  score: number;
  lookupCount: number;
  lookupsSinceCorrect: number;
  correctCount: number;
  wrongCount: number;
  lastReviewedAt: string | null;
  createdAt: string;
};

export type Preferences = { quizTypes: QuizType[]; questionCount: number };

export const DEFAULT_PREFERENCES: Preferences = {
  quizTypes: ["word-to-meaning", "meaning-to-word"],
  questionCount: 10,
};

export const LINK_KINDS = ["similar", "opposite"] as const;
export type LinkKind = (typeof LINK_KINDS)[number];

/** A pairing between two of the user's words, by id. */
export type Link = { a: string; b: string; kind: LinkKind };

/** Words listed as similar or opposite, lowercased. */
export type Relations = { similar: string[]; opposite: string[] };

/** Raised when the sources change, so every word is checked again. */
export const RELATIONS_VERSION = 2;
