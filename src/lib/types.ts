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
