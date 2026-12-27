"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { api } from "@/lib/client";
import { normalizeTerm } from "@/lib/text";
import type { Link as WordLink, LinkKind, Word } from "@/lib/types";
import { WordGraph, type Term } from "./WordGraph";

const kinds: Record<LinkKind, { label: string; text: string }> = {
  similar: { label: "Similar", text: "text-plum" },
  opposite: { label: "Opposite", text: "text-counter" },
};

/** The words linked to this one, as a graph and as lists. Links are made automatically; this adds or removes one by hand. */
export function Related({ word, terms, links }: { word: Word; terms: Term[]; links: WordLink[] }) {
  const router = useRouter();
  const termOf = useMemo(() => new Map(terms.map((t) => [t.id, t.term])), [terms]);
  const linked = useMemo(
    () =>
      links
        .flatMap((l) => (l.a === word.id ? [{ id: l.b, kind: l.kind }] : l.b === word.id ? [{ id: l.a, kind: l.kind }] : []))
        .map((n) => ({ ...n, term: termOf.get(n.id) ?? "" }))
        .sort((a, b) => a.term.localeCompare(b.term)),
    [links, termOf, word.id],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<LinkKind>("similar");
  const [search, setSearch] = useState("");
  const isLinked = new Set(linked.map((n) => n.id));
  const query = normalizeTerm(search);
  const matches = query
    ? terms
        .filter((t) => t.id !== word.id && !isLinked.has(t.id) && normalizeTerm(t.term).includes(query))
        .sort((a, b) => Number(!a.term.startsWith(query)) - Number(!b.term.startsWith(query)) || a.term.localeCompare(b.term))
        .slice(0, 6)
    : [];

  async function change(method: "POST" | "DELETE", otherId: string, linkKind?: LinkKind) {
    setBusy(true);
    setError("");
    try {
      await api(`/api/words/${word.id}/links`, method, { otherId, kind: linkKind });
      setSearch("");
      router.refresh();
    } catch (caught) {
      setError((caught as Error).message);
    }
    setBusy(false);
  }

  return (
    <section className="sheet space-y-5 p-5 sm:p-7" aria-labelledby="related">
      <h2 id="related" className="font-serif text-2xl">Related words</h2>

      {linked.length > 0 ? (
        <>
          <WordGraph key={word.id} centerId={word.id} terms={terms} links={links} />
          {(Object.keys(kinds) as LinkKind[]).map((k) => {
            const list = linked.filter((n) => n.kind === k);
            if (!list.length) return null;
            return (
              <div key={k} className="space-y-2">
                <h3 className={`text-sm font-semibold ${kinds[k].text}`}>{kinds[k].label}</h3>
                <ul className="flex flex-wrap gap-2">
                  {list.map((n) => (
                    <li key={n.id} className="inline-flex items-center rounded-full border border-line bg-surface">
                      <Link href={`/words/${n.id}`} className="py-1.5 pr-1 pl-3.5 font-serif text-lg hover:text-plum">{n.term}</Link>
                      <button
                        type="button"
                        className="grid size-8 cursor-pointer place-items-center rounded-full text-faint hover:text-bad disabled:cursor-default"
                        onClick={() => change("DELETE", n.id)}
                        disabled={busy}
                        aria-label={`Unlink ${n.term}`}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </>
      ) : (
        <p className="text-[0.95rem] text-muted">
          No related words yet. Words you save are linked automatically when the dictionary lists them as similar or
          opposite; you can also link one yourself.
        </p>
      )}

      {adding ? (
        <div className="space-y-3 border-t border-line pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted">Link as</span>
            <div role="group" aria-label="Kind of link" className="flex gap-1">
              {(Object.keys(kinds) as LinkKind[]).map((k) => (
                <button key={k} type="button" className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>{kinds[k].label}</button>
              ))}
            </div>
          </div>
          <input
            className="field"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search your words"
            aria-label="Search your words to link"
            autoCapitalize="none"
            autoFocus
          />
          {query && (
            matches.length ? (
              <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
                {matches.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      className="flex w-full cursor-pointer items-baseline justify-between gap-3 px-4 py-2.5 text-left hover:bg-wash disabled:cursor-default"
                      onClick={() => change("POST", t.id, kind)}
                      disabled={busy}
                    >
                      <span className="font-serif text-lg">{t.term}</span>
                      <span className={`text-sm ${kinds[kind].text}`}>Link as {kind}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">None of your words match. Save the word first, then link it.</p>
            )
          )}
          <button type="button" className="link text-sm" onClick={() => { setAdding(false); setSearch(""); }}>Done</button>
        </div>
      ) : (
        <button type="button" className="btn-soft" onClick={() => setAdding(true)}>Link a word</button>
      )}
      {error && <p role="alert" className="text-bad">{error}</p>}
    </section>
  );
}
