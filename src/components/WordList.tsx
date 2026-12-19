"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useRef, useState } from "react";
import { api } from "@/lib/client";
import { normalizeTerm } from "@/lib/text";
import type { Word } from "@/lib/types";
import { Familiarity } from "./Familiarity";
import { Page } from "./Masthead";
import { WordPeek } from "./WordPeek";
import { partLabel } from "./Senses";

const sorts = {
  newest: { label: "Newest", compare: (a: Word, b: Word) => b.createdAt.localeCompare(a.createdAt) },
  az: { label: "A–Z", compare: (a: Word, b: Word) => a.term.localeCompare(b.term) },
  looked: { label: "Looked up", compare: (a: Word, b: Word) => b.lookupCount - a.lookupCount },
  weakest: { label: "Weakest", compare: (a: Word, b: Word) => a.score - b.score || b.wrongCount - a.wrongCount },
};

/** Words starting with the query, then words containing it, then meaning matches. */
function rank(word: Word, query: string) {
  const term = normalizeTerm(word.term);
  if (term === query) return 0;
  if (term.startsWith(query)) return 1;
  if (term.includes(query)) return 2;
  return word.meanings.some((m) => m.definition.toLowerCase().includes(query)) ? 3 : null;
}

export function WordList({ words }: { words: Word[] }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<keyof typeof sorts>("newest");
  const query = normalizeTerm(useDeferredValue(search));
  const [peek, setPeek] = useState<Word>();
  // Press and hold a word to preview it. The click that ends a hold must not open the word.
  const hold = useRef<{ timer?: number; x: number; y: number; touch: boolean; done: boolean }>({ x: 0, y: 0, touch: false, done: false });

  function show(word: Word) {
    window.clearTimeout(hold.current.timer);
    hold.current.done = true;
    navigator.vibrate?.(10);
    setPeek(word);
  }

  function press(event: React.PointerEvent, word: Word) {
    window.clearTimeout(hold.current.timer);
    hold.current = { x: event.clientX, y: event.clientY, touch: event.pointerType === "touch", done: false };
    if (event.button === 0) hold.current.timer = window.setTimeout(() => show(word), 450);
  }

  function move(event: React.PointerEvent) {
    if (Math.hypot(event.clientX - hold.current.x, event.clientY - hold.current.y) > 10) window.clearTimeout(hold.current.timer);
  }

  const release = () => window.clearTimeout(hold.current.timer);

  const results = query
    ? words
        .flatMap((word) => {
          const score = rank(word, query);
          return score === null ? [] : [{ word, score }];
        })
        .sort((a, b) => a.score - b.score || a.word.term.localeCompare(b.word.term))
    : [...words].sort(sorts[sort].compare).map((word) => ({ word, score: null }));

  // Opening a word from search results counts as a lookup.
  function countLookup(id: string) {
    if (query) api(`/api/words/${id}/lookup`, "POST").catch(() => {});
  }

  function openFirst(event: React.FormEvent) {
    event.preventDefault();
    const first = results[0]?.word;
    if (!query || !first) return;
    countLookup(first.id);
    router.push(`/words/${first.id}`);
  }

  // Guide words, as at the head of a dictionary page: the first and last word in the book.
  const alphabetical = words.map((word) => word.term).sort((a, b) => a.localeCompare(b));
  const guide =
    alphabetical.length > 1 ? `${alphabetical[0]} – ${alphabetical.at(-1)}` : undefined;

  return (
    <Page title="Your words" aside={guide}>
      <form onSubmit={openFirst} role="search" className="relative">
        <svg viewBox="0 0 24 24" className="pointer-events-none absolute top-1/2 left-5 size-5 -translate-y-1/2 text-faint" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden>
          <path d="M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zm4.5 10.5L20 20" />
        </svg>
        <input
          id="search"
          className="field rounded-full! py-4! pl-13!"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search a word or a meaning"
          aria-label="Search words or meanings"
          autoCapitalize="none"
        />
      </form>

      {words.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="text-sm text-muted">{query ? `${results.length} of ${words.length}` : words.length} {words.length === 1 ? "word" : "words"}. Press and hold one to preview it.</p>
          {!query && words.length > 1 && (
            <div role="group" aria-label="Sort" className="-mx-1 flex max-w-full overflow-x-auto p-1">
              {(Object.keys(sorts) as (keyof typeof sorts)[]).map((key) => (
                <button key={key} type="button" className="chip" aria-pressed={sort === key} onClick={() => setSort(key)}>
                  {sorts[key].label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {results.length > 0 && (
        <ul className="sheet divide-y divide-line overflow-hidden">
          {results.map(({ word, score }) => {
            const meaning =
              (score === 3 && word.meanings.find((m) => m.definition.toLowerCase().includes(query))) || word.meanings[0];
            return (
              <li key={word.id}>
                <Link
                  href={`/words/${word.id}`}
                  onClick={(event) => {
                    if (hold.current.done) return event.preventDefault();
                    countLookup(word.id);
                  }}
                  onPointerDown={(event) => press(event, word)}
                  onPointerMove={move}
                  onPointerUp={release}
                  onPointerCancel={release}
                  onPointerLeave={release}
                  onContextMenu={(event) => {
                    // A long press on a phone; a right-click keeps the browser's menu.
                    if (!hold.current.touch) return;
                    event.preventDefault();
                    show(word);
                  }}
                  className="block px-5 py-4 select-none hover:bg-wash focus-visible:-outline-offset-2 sm:px-7 [-webkit-touch-callout:none]"
                >
                  <span className="flex items-center justify-between gap-3">
                    <span className="min-w-0 font-serif text-[1.7rem] leading-tight break-words">
                      {word.term}
                      {meaning.partOfSpeech && (
                        <em className="ml-2 text-base text-plum">{partLabel(meaning.partOfSpeech)}</em>
                      )}
                    </span>
                    <span className="shrink-0 text-plum">
                      <Familiarity word={word} />
                    </span>
                  </span>
                  <span className="mt-1 line-clamp-1 text-[0.95rem] break-words text-muted">{meaning.definition}</span>
                  {word.lookupCount > 0 && (
                    <span className="mt-1 block text-xs text-faint">looked up {word.lookupCount}×</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {query && results.every(({ score }) => score !== 0) && (
        <Link href={`/words/new?term=${encodeURIComponent(search.trim())}`} className="btn w-full">
          Look up “{normalizeTerm(search)}”
        </Link>
      )}

      {!words.length && (
        <div className="plate space-y-4">
          <h2 className="headword text-4xl">Start your dictionary</h2>
          <p className="max-w-sm text-lilac">Every word you look up and save is kept here, ready to quiz you on.</p>
          <div className="flex flex-wrap gap-2">
            <Link href="/words/new" className="btn-soft">Look up your first word</Link>
            <Link href="/import" className="btn-soft">Import a list</Link>
          </div>
        </div>
      )}
      <WordPeek word={peek} onClose={() => setPeek(undefined)} onOpen={(word) => countLookup(word.id)} />
    </Page>
  );
}
