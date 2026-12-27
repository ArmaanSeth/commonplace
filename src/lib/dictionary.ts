import { containsTerm, normalizeTerm } from "./text";
import type { Meaning } from "./types";

type Entry = {
  meanings?: {
    partOfSpeech?: string;
    definitions?: { definition?: string; example?: string; synonyms?: string[]; antonyms?: string[] }[];
    synonyms?: string[];
    antonyms?: string[];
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

type WiktionaryGroup = {
  partOfSpeech?: string;
  definitions?: { definition?: string; examples?: string[] }[];
};

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " " };

/** Wiktionary answers in HTML; this keeps the words. */
function plain(html: string) {
  return html
    .replace(/<(style|script)[^>]*>[\s\S]*?<\/\1>/g, "")
    .split(/<(?:ol|ul|dl)\b/)[0] // Sub-senses and quotations listed under a definition.
    .replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&(\w+);/g, (entity, name) => ENTITIES[name] ?? entity)
    .replace(/\s+/g, " ")
    .trim();
}

/** Puts a Wiktionary response into the shape `toMeanings` reads. */
export function fromWiktionary(body: { en?: WiktionaryGroup[] }): Entry[] {
  return [
    {
      meanings: (body.en ?? []).map((group) => ({
        partOfSpeech: group.partOfSpeech?.toLowerCase(),
        definitions: (group.definitions ?? []).flatMap((item) => {
          const definition = plain(item.definition ?? "").slice(0, 1000);
          const example = plain(item.examples?.[0] ?? "");
          // Editors leave requests where an example is missing.
          const usable = example.length <= 300 && !/can we (add|verify)/i.test(example);
          return definition ? [{ definition, example: usable ? example : undefined }] : [];
        }),
      })),
    },
  ];
}

const sources = [
  {
    name: "dictionaryapi.dev",
    url: (word: string) => `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`,
    read: (body: unknown) => toMeanings(body as Entry[]),
  },
  {
    name: "Wiktionary",
    url: (word: string) => `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(word.replace(/ /g, "_"))}`,
    read: (body: unknown) => toMeanings(fromWiktionary(body as { en?: WiktionaryGroup[] })),
  },
];

/** Asks each source in turn until one has the word. */
async function fetchMeanings(word: string) {
  let missing = false;
  for (const source of sources) {
    try {
      const response = await fetch(source.url(word), {
        // Wikimedia wants servers to say what they are. Browsers already do.
        headers: typeof window === "undefined" ? { "user-agent": "Commonplace/0.1 (vocabulary app)" } : undefined,
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) {
        const meanings = source.read(await response.json());
        if (meanings.length) return meanings;
      }
      if (response.ok || response.status === 404) missing = true;
      else console.warn(`${source.name} answered ${response.status}`);
    } catch (error) {
      console.warn(`${source.name} failed:`, (error as Error).message);
    }
  }
  throw missing
    ? new LookupError("No dictionary entry found. You can type the meaning yourself.", 404)
    : new LookupError("The dictionary isn't responding. You can type the meaning yourself.", 502);
}

/**
 * Run this in the browser. The dictionaries limit requests by address, and a host like Vercel
 * shares its addresses with many other apps, so lookups from the server get turned away.
 *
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

/** Synonyms and antonyms the dictionary lists for a word, lowercased. */
export function toRelated(entries: Entry[]) {
  const groups = entries.flatMap((entry) => entry.meanings ?? []);
  const gather = (pick: (item: { synonyms?: string[]; antonyms?: string[] }) => string[] | undefined) =>
    [...new Set(groups.flatMap((group) => [group, ...(group.definitions ?? [])]).flatMap((item) => pick(item) ?? []).map(normalizeTerm))];
  return { similar: gather((item) => item.synonyms), opposite: gather((item) => item.antonyms) };
}

type Datamuse = { word: string }[];

/** Datamuse (free, no key; built on WordNet) has far more synonyms than the dictionary. */
async function datamuse(query: string) {
  const response = await fetch(`https://api.datamuse.com/words?${query}`, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`Datamuse answered ${response.status}`);
  return ((await response.json()) as Datamuse).map((item) => item.word);
}

async function dictionaryRelations(word: string) {
  const response = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, {
    signal: AbortSignal.timeout(8000),
  });
  if (response.ok) return toRelated(await response.json());
  if (response.status === 404) return { similar: [], opposite: [] };
  throw new Error(`dictionaryapi.dev answered ${response.status}`);
}

/**
 * What a word is similar or opposite to, from the dictionary and Datamuse together. "Means like"
 * results are included, closest first, because rarer words seldom name each other as synonyms.
 * Run in the browser, like `lookUp`. Null when a source couldn't be asked, so it can be tried again.
 */
export async function fetchRelated(word: string) {
  const term = encodeURIComponent(word);
  try {
    const [dictionary, synonyms, alike, antonyms] = await Promise.all([
      dictionaryRelations(word),
      datamuse(`rel_syn=${term}&max=50`),
      datamuse(`ml=${term}&max=40`),
      datamuse(`rel_ant=${term}&max=20`),
    ]);
    const unique = (list: string[]) => [...new Set(list.map(normalizeTerm))].filter((t) => t && t !== normalizeTerm(word));
    return {
      similar: unique([...dictionary.similar, ...synonyms, ...alike]),
      opposite: unique([...dictionary.opposite, ...antonyms]),
    };
  } catch {
    return null;
  }
}
