import { blankTerm, containsTerm, normalizeTerm } from "../text";
import { QUIZ_TYPES, type Meaning, type QuizType, type Word } from "../types";
import { weight, weightedOrder } from "./weight";

export type Question = {
  wordId: string;
  type: QuizType;
  term: string;
  meanings: Meaning[];
  prompt: string;
} & ({ options: string[]; answerIndex: number } | { options?: undefined; answerIndex?: undefined });

const OPTIONS = 4;
const key = (text: string) => normalizeTerm(text).replace(/[.!?;,]+$/, "");

function shuffle<T>(items: T[], random: () => number) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const pick = <T>(items: T[], random: () => number) => items[Math.floor(random() * items.length)];

/** True when the two words have a meaning in common, so neither can be a wrong option for the other. */
function shareMeaning(a: Word, b: Word) {
  const mine = new Set(a.meanings.map((m) => key(m.definition)));
  return b.meanings.some((m) => mine.has(key(m.definition)));
}

/** Words usable as wrong options, those with the same part of speech first. */
function others(target: Word, words: Word[], partOfSpeech: string, random: () => number) {
  const usable = shuffle(words.filter((w) => w.id !== target.id && !shareMeaning(w, target)), random);
  const same = (w: Word) => partOfSpeech !== "" && w.meanings.some((m) => m.partOfSpeech === partOfSpeech);
  return [...usable.filter(same), ...usable.filter((w) => !same(w))];
}

function choices(answer: string, wrong: string[], random: () => number) {
  const seen = new Set([key(answer)]);
  const distinct = wrong.filter((text) => !seen.has(key(text)) && seen.add(key(text)));
  if (distinct.length < OPTIONS - 1) return null;
  const options = shuffle([answer, ...distinct.slice(0, OPTIONS - 1)], random);
  return { options, answerIndex: options.indexOf(answer) };
}

const blankable = (word: Word) =>
  word.meanings.flatMap((meaning) =>
    meaning.examples.filter((text) => containsTerm(text, word.term)).map((text) => ({ text, meaning })),
  );

export function makeQuestion(word: Word, type: QuizType, words: Word[], random = Math.random): Question | null {
  const base = { wordId: word.id, type, term: word.term, meanings: word.meanings };

  if (type === "type-meaning") return { ...base, prompt: word.term };

  if (type === "fill-blank") {
    const found = blankable(word);
    if (!found.length) return null;
    const { text, meaning } = pick(found, random);
    const wrong = others(word, words, meaning.partOfSpeech, random).map((w) => w.term);
    const set = choices(word.term, wrong, random);
    return set && { ...base, prompt: blankTerm(text, word.term), ...set };
  }

  const meaning = pick(word.meanings, random);
  const wrong = others(word, words, meaning.partOfSpeech, random);
  // Definitions that mention the word itself would give the answer away.
  const hide = (text: string) => blankTerm(text, word.term);

  if (type === "meaning-to-word") {
    const set = choices(word.term, wrong.map((w) => w.term), random);
    return set && { ...base, prompt: hide(meaning.definition), ...set };
  }

  const definitions = wrong.map((w) => {
    const same = w.meanings.filter((m) => m.partOfSpeech === meaning.partOfSpeech);
    const other = pick(same.length ? same : w.meanings, random);
    return blankTerm(other.definition, w.term);
  });
  const set = choices(hide(meaning.definition), definitions, random);
  return set && { ...base, prompt: word.term, ...set };
}

export function buildQuiz(words: Word[], types: QuizType[], count: number, random = Math.random, now = new Date()) {
  const questions: Question[] = [];
  for (const word of weightedOrder(words, (w) => weight(w, now), random)) {
    if (questions.length === count) break;
    for (const type of shuffle(types, random)) {
      const question = makeQuestion(word, type, words, random);
      if (question) {
        questions.push(question);
        break;
      }
    }
  }
  return questions;
}

/** Which quiz types the current catalogue can support. */
export function availableTypes(words: Word[]) {
  return QUIZ_TYPES.filter((type) => words.some((word) => makeQuestion(word, type, words)));
}
