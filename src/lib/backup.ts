import { normalizeTerm } from "./text";
import { LINK_KINDS, type LinkKind, type Meaning } from "./types";

/** A word read back from a Commonplace backup, ready to save as it was. */
export type BackupWord = { term: string; meanings: Meaning[]; source: string | null; related: { term: string; kind: LinkKind }[] };

// The limits `wordInput` accepts, so a restored word always saves.
const MEANINGS = 10;
const EXAMPLES = 5;

function meaning(partOfSpeech: unknown, definition: unknown, examples: unknown): Meaning | null {
  const text = typeof definition === "string" ? definition.trim().slice(0, 1000) : "";
  if (!text) return null;
  return {
    partOfSpeech: typeof partOfSpeech === "string" ? partOfSpeech.trim().slice(0, 40) : "",
    definition: text,
    examples: (Array.isArray(examples) ? examples : [])
      .filter((e): e is string => typeof e === "string" && Boolean(e.trim()))
      .map((e) => e.trim().slice(0, 500))
      .slice(0, EXAMPLES),
  };
}

function word(term: unknown, meanings: (Meaning | null)[], source: unknown, related: BackupWord["related"] = []): BackupWord | null {
  const name = typeof term === "string" ? normalizeTerm(term).slice(0, 100) : "";
  const kept = meanings.filter((m): m is Meaning => m !== null).slice(0, MEANINGS);
  if (!name || !kept.length) return null;
  return { term: name, meanings: kept, source: typeof source === "string" && source.trim() ? source.trim().slice(0, 200) : null, related };
}

function fromJson(data: unknown): BackupWord[] {
  if (!Array.isArray(data)) throw new BackupError();
  return data.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const { term, meanings, source, related } = item as Record<string, unknown>;
    const links = (Array.isArray(related) ? related : []).flatMap((r) => {
      const { term: other, kind } = (r ?? {}) as Record<string, unknown>;
      return typeof other === "string" && LINK_KINDS.includes(kind as LinkKind) ? [{ term: normalizeTerm(other), kind: kind as LinkKind }] : [];
    });
    const read = (Array.isArray(meanings) ? meanings : []).map((m) => {
      const { partOfSpeech, definition, examples } = (m ?? {}) as Record<string, unknown>;
      return meaning(partOfSpeech, definition, examples);
    });
    return word(term, read, source, links) ?? [];
  });
}

/** Splits CSV into rows of cells, honouring quotes and doubled quotes. */
function cells(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") row.push(cell), (cell = "");
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  // The export puts ' before cells that would otherwise run as spreadsheet formulas.
  return rows.map((r) => r.map((value) => value.replace(/^'(?=[=+\-@\t\r])/, "")));
}

function fromCsv(text: string): BackupWord[] {
  const [header, ...rows] = cells(text);
  const columns = header?.map((name) => name.trim().toLowerCase()) ?? [];
  const at = (name: string) => columns.indexOf(name);
  if (at("word") < 0 || at("meaning") < 0) throw new BackupError();
  // One row per meaning: rows of the same word are gathered.
  const grouped = new Map<string, { term: string; source: string; meanings: (Meaning | null)[] }>();
  for (const row of rows) {
    const term = normalizeTerm(row[at("word")] ?? "");
    if (!term) continue;
    const examples = (row[at("examples")] ?? "").split(" | ");
    const entry = grouped.get(term) ?? { term, source: row[at("source")] ?? "", meanings: [] };
    entry.meanings.push(meaning(row[at("part of speech")], row[at("meaning")], examples));
    grouped.set(term, entry);
  }
  return [...grouped.values()].flatMap((g) => word(g.term, g.meanings, g.source) ?? []);
}

export class BackupError extends Error {
  constructor() {
    super("This isn't a Commonplace backup. Choose a CSV or JSON file downloaded from Account → Backup.");
  }
}

/** Reads a backup file's text. Throws `BackupError` when it isn't one. */
export function parseBackup(text: string): BackupWord[] {
  const body = text.replace(/^\uFEFF/, "").trim();
  let words: BackupWord[];
  if (body.startsWith("[")) {
    try {
      words = fromJson(JSON.parse(body));
    } catch {
      throw new BackupError();
    }
  } else words = fromCsv(body);
  if (!words.length) throw new BackupError();
  // A word listed twice keeps its first entry.
  return [...new Map(words.reverse().map((w) => [w.term, w])).values()].reverse();
}
