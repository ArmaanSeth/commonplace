import { normalizeTerm } from "./text";

/** A word found in pasted notes or tab links. `likely` is false when it may not be a word to learn. */
export type Found = { term: string; definition: string; likely: boolean };

const LINK = /(?:https?:\/\/|www\.)\S+|\b(?:[\w-]+\.)+(?:com|org|net|in)\/\S*/gi;
const SEARCH_SITE = /(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com)$/;
const DICTIONARY_SITE =
  /(^|\.)(merriam-webster\.com|dictionary\.cambridge\.org|dictionary\.com|thesaurus\.com|vocabulary\.com|collinsdictionary\.com|oxfordlearnersdictionaries\.com|wiktionary\.org|thefreedictionary\.com)$/;
const SITE_TITLE = /merriam-webster|cambridge (english )?dictionary|dictionary\.com|vocabulary\.com|collins|wiktionary|oxford/i;

// What people type around a word when they search for it.
const ASKING = [
  /^(?:what(?: is|'s)? )?(?:the )?(?:meaning|definition|synonyms?|antonyms?|pronunciation) (?:of|for) /,
  /^define /,
  /^what does (.+) mean$/,
  / (?:meaning|definition|synonyms?|antonyms?|pronunciation|means)(?: in (?:english|hindi))?$/,
  / in (?:english|hindi)$/,
];

const words = (text: string) => text.split(" ").length;

function clean(text: string) {
  const term = normalizeTerm(text).replace(/^["'“‘]+|["'”’.,;:!?]+$/g, "");
  return /\p{L}/u.test(term) && term.length <= 100 ? term : "";
}

function fromSearch(query: string): Found | null {
  let term = clean(query);
  let asked = false;
  for (const pattern of ASKING) {
    if (!pattern.test(term)) continue;
    // Only "what does … mean" captures the word; the other patterns are just removed.
    term = clean(term.replace(pattern, (_, word) => (typeof word === "string" ? word : "")));
    asked = true;
  }
  if (!term || words(term) > 5) return null;
  return { term, definition: "", likely: asked || words(term) === 1 };
}

function fromLink(link: string): Found | null {
  try {
    const url = new URL(/^https?:/i.test(link) ? link : `https://${link}`);
    if (SEARCH_SITE.test(url.hostname)) return fromSearch(url.searchParams.get("q") ?? "");
    if (!DICTIONARY_SITE.test(url.hostname)) return null;
    const last = url.pathname.split("/").filter(Boolean).at(-1) ?? "";
    // Oxford numbers its entries (bank_1) and several sites join phrases with - or _.
    const term = clean(decodeURIComponent(last).replace(/_\d+$/, "").replace(/\.html?$/, "").replace(/[-_+]/g, " "));
    return term ? { term, definition: "", likely: true } : null;
  } catch {
    return null;
  }
}

function fromLine(line: string): (Found | null)[] {
  const text = line.replace(/^\s*(?:[-*•◦▪☐☑✓]|\d+[.)])\s*/, "").trim();
  if (!text) return [];
  const title = text.match(/^(.+?) - Google Search$/i);
  if (title) return [fromSearch(title[1])];
  // Page titles copied along with their links; the link says it better.
  if (SITE_TITLE.test(text)) return [null];

  const word = (value: string, definition = ""): Found | null => {
    const term = clean(value);
    return term && words(term) <= 5 ? { term, definition, likely: true } : null;
  };
  const pair = text.match(/^(.{1,60}?)(?:\s*[:=–—]\s*|\s+-\s+)(.+)$/);
  if (pair) return [word(pair[1], pair[2].trim().slice(0, 1000))];

  const listed = text.split(/[,;]/).map((part) => part.trim()).filter(Boolean);
  if (listed.length > 1 && listed.every((part) => words(part) <= 3)) return listed.map((part) => word(part));
  return [word(text)];
}

/** Reads words out of pasted notes and tab links. `ignored` counts lines and links with no word in them. */
export function parseImport(text: string) {
  const found = new Map<string, Found>();
  let ignored = 0;
  for (const line of text.split(/\r?\n/)) {
    const links = line.match(LINK);
    for (const item of links ? links.map(fromLink) : fromLine(line)) {
      if (!item) {
        ignored++;
        continue;
      }
      const earlier = found.get(item.term);
      found.set(item.term, {
        term: item.term,
        definition: earlier?.definition || item.definition,
        likely: item.likely || Boolean(earlier?.likely),
      });
    }
  }
  return { found: [...found.values()], ignored };
}
