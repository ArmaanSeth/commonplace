import { z } from "zod";
import { LINK_KINDS, QUIZ_TYPES } from "./types";

const meaning = z.object({
  partOfSpeech: z.string().trim().max(40).default(""),
  definition: z.string().trim().min(1, "Each meaning needs a definition").max(1000),
  examples: z.array(z.string().trim().max(500)).max(5).default([]).transform((list) => list.filter(Boolean)),
});

export const wordInput = z.object({
  term: z.string().trim().min(1, "Enter a word").max(100),
  meanings: z.array(meaning).min(1, "Add at least one meaning").max(10),
  source: z.string().trim().max(200).nullish().transform((value) => value || null),
});
export type WordInput = z.infer<typeof wordInput>;

const quizTypes = z.array(z.enum(QUIZ_TYPES)).min(1, "Pick at least one quiz type");

export const preferencesInput = z.object({
  quizTypes,
  questionCount: z.number().int().min(1).max(50),
});

export const answerInput = z.object({
  wordId: z.uuid(),
  mode: z.enum(QUIZ_TYPES),
  correct: z.boolean(),
});

export const linkInput = z.object({ otherId: z.uuid(), kind: z.enum(LINK_KINDS) });
export const unlinkInput = z.object({ otherId: z.uuid() });

const relatedTerms = z.array(z.string().trim().max(100)).max(300);
export const relationsInput = z.object({ similar: relatedTerms, opposite: relatedTerms });
