/** The form used to decide whether two words are the same. */
export function normalizeTerm(term: string) {
  return term.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Matches a word and its common English endings: mitigate, mitigates, mitigating. */
export function termPattern(term: string) {
  const base = normalizeTerm(term);
  const forms = [`${escape(base)}(?:s|es|d|ed|ing|r|st|ly)?`];
  if (/[a-z]{2}e$/.test(base)) forms.push(`${escape(base.slice(0, -1))}(?:ing|ed)`);
  if (/[^aeiou]y$/.test(base)) forms.push(`${escape(base.slice(0, -1))}(?:ies|ied|ier|iest|ily)`);
  // Doubled final consonant: flit -> flitting.
  if (/[^aeiou][aeiou][bdglmnprt]$/.test(base)) forms.push(`${escape(base)}${base.at(-1)}(?:ed|ing)`);
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${forms.join("|")})(?![\\p{L}\\p{N}])`, "giu");
}

export const containsTerm = (text: string, term: string) => termPattern(term).test(text);

export const blankTerm = (text: string, term: string) => text.replace(termPattern(term), "_____");

/**
 * The word or short phrase to look up from a piece of selected text, or undefined when the
 * selection is not worth a lookup (too long, or no letters).
 */
export function cleanSelection(selected: string) {
  const text = normalizeTerm(selected).replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
  if (!text || text.length > 40 || text.split(" ").length > 3 || !/\p{L}/u.test(text)) return undefined;
  return text;
}
