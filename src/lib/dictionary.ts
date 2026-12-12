import { containsTerm } from "./text";
import type { Meaning } from "./types";

type Entry = {
  meanings?: {
    partOfSpeech?: string;
    definitions?: { definition?: string; example?: string }[];
  }[];
};

/** Turns a dictionaryapi.dev response into up to three meanings. */
export function toMeanings(entries: Entry[]): Meaning[] {
  const meanings: Meaning[] = [];
  for (const group of entries.flatMap((entry) => entry.meanings ?? [])) {
    const partOfSpeech = group.partOfSpeech ?? "";
    if (meanings.some((meaning) => meaning.partOfSpeech === partOfSpeech)) continue;
    const definitions = group.definitions ?? [];
    const chosen = definitions.find((item) => item.example) ?? definitions[0];
    if (!chosen?.definition) continue;
    const examples = definitions.flatMap((item) => item.example ?? []).slice(0, 2);
    meanings.push({ partOfSpeech, definition: chosen.definition, examples });
    if (meanings.length === 3) break;
  }
  return meanings;
}

/** Picks short sentences that really use the word, shortest first. */
export function toExamples(sentences: { text: string; is_unapproved?: boolean }[], word: string) {
  // "His answer was laconic." and "Her answer was laconic." count as the same sentence.
  const shape = (text: string) => text.toLowerCase().split(/\s+/).slice(1).join(" ");
  return sentences
    .filter((s) => !s.is_unapproved && s.text.length <= 140 && containsTerm(s.text, word))
    .map((s) => s.text)
    .filter((text) => text.split(/\s+/).length >= 4)
    .sort((a, b) => a.length - b.length)
    .filter((text, index, all) => all.findIndex((other) => shape(other) === shape(text)) === index)
    .slice(0, 2);
}

/** Example sentences from Tatoeba (CC BY 2.0 FR). Returns none if the service is unavailable. */
export async function fetchExamples(word: string): Promise<string[]> {
  const query = new URLSearchParams({ lang: "eng", q: word, sort: "relevance", limit: "30" });
  try {
    const response = await fetch(`https://api.tatoeba.org/unstable/sentences?${query}`, {
      signal: AbortSignal.timeout(8000),
    });
    return response.ok ? toExamples((await response.json()).data ?? [], word) : [];
  } catch {
    return [];
  }
}

export class LookupError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function fetchMeanings(word: string) {
  const unavailable = () => new LookupError("The dictionary isn't responding. You can type the meaning yourself.", 502);
  let response: Response;
  try {
    response = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, {
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw unavailable();
  }
  const missing = new LookupError("No dictionary entry found. You can type the meaning yourself.", 404);
  if (response.status === 404) throw missing;
  if (!response.ok) throw unavailable();
  const meanings = toMeanings(await response.json().catch(() => []));
  if (!meanings.length) throw missing;
  return meanings;
}

/**
 * Meanings from the dictionary, with example sentences filled in where it has none.
 * The sentence service is slow and answers one request at a time, so bulk work can leave it for later.
 */
export async function lookUp(word: string, { withSentences = true } = {}) {
  const [meanings, examples] = await Promise.all([fetchMeanings(word), withSentences ? fetchExamples(word) : []]);
  // Sentences don't say which meaning they use. A word that can be an adjective usually is one.
  const target = meanings.find((meaning) => meaning.partOfSpeech === "adjective") ?? meanings[0];
  if (meanings.every((meaning) => !meaning.examples.length)) target.examples = examples;
  return meanings;
}
