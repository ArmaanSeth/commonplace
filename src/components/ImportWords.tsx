"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/client";
import { parseImport, type Found } from "@/lib/import";
import { normalizeTerm } from "@/lib/text";
import type { Meaning, Word } from "@/lib/types";
import { Page } from "./Masthead";

type Row = Found & { id: number; checked: boolean };
type Failed = { row: Row; reason: string };

// Most of the wait is for the dictionary, so several words go at once. Kept low because
// it is free and turns away heavy users.
const AT_ONCE = 5;

export function ImportWords({ saved }: { saved: string[] }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Row[]>();
  const [ignored, setIgnored] = useState(0);
  const [already, setAlready] = useState(0);
  const [progress, setProgress] = useState<{ done: number; total: number }>();
  const [result, setResult] = useState<{ added: number; skipped: number; failed: Failed[]; left: Row[] }>();
  const [error, setError] = useState("");
  const stop = useRef(false);
  const open = useRef(true);
  // Saved words still waiting for example sentences.
  const queue = useRef<string[]>([]);
  const filling = useRef(false);
  const [waiting, setWaiting] = useState(0);

  // Leaving the page ends the import.
  useEffect(() => {
    open.current = true;
    stop.current = false;
    return () => {
      open.current = false;
      stop.current = true;
    };
  }, []);

  // Runs after the words are safely saved. One at a time, as the sentence service requires.
  async function addSentences() {
    if (filling.current) return;
    filling.current = true;
    while (open.current && queue.current.length) {
      // A word with no sentences to be found is fine; its page can search again.
      await api(`/api/words/${queue.current[0]}/examples`, "POST").catch(() => {});
      queue.current.shift();
      setWaiting(queue.current.length);
    }
    filling.current = false;
  }

  function read(event: React.FormEvent) {
    event.preventDefault();
    const { found, ignored } = parseImport(text);
    const known = new Set(saved.map(normalizeTerm));
    const fresh = found.filter((item) => !known.has(item.term));
    setIgnored(ignored);
    setAlready(found.length - fresh.length);
    if (!fresh.length) return setError(found.length ? "You already have every word in this text." : "No words found in this text.");
    setError("");
    setRows(fresh.map((item, id) => ({ ...item, id, checked: item.likely })));
  }

  const change = (id: number, update: Partial<Row>) =>
    setRows((list) => list?.map((row) => (row.id === id ? { ...row, ...update } : row)));

  async function save(chosen: Row[]) {
    let added = 0;
    let skipped = 0;
    const failed: Failed[] = [];
    let done = 0;
    let next = 0;
    setResult(undefined);
    setProgress({ done, total: chosen.length });

    async function work() {
      while (!stop.current && next < chosen.length) {
        const row = chosen[next++];
        const term = normalizeTerm(row.term);
        try {
          const meanings = row.definition
            ? [{ definition: row.definition }]
            : await api<Meaning[]>(`/api/dictionary?word=${encodeURIComponent(term)}&examples=0`);
          const word = await api<Word>("/api/words", "POST", { term, meanings, source: "Imported" });
          if (word.meanings.every((meaning) => !meaning.examples.length)) queue.current.push(word.id);
          added++;
        } catch (caught) {
          if (caught instanceof ApiError && caught.body.existingId) skipped++;
          else failed.push({ row, reason: (caught as Error).message });
        }
        setProgress({ done: ++done, total: chosen.length });
      }
    }
    await Promise.all(Array.from({ length: AT_ONCE }, work));
    setResult({ added, skipped, failed, left: chosen.slice(next) });
    setProgress(undefined);
    stop.current = false;
    router.refresh();
    setWaiting(queue.current.length);
    addSentences();
  }

  function restart() {
    setRows(undefined);
    setResult(undefined);
    setText("");
  }

  if (progress) {
    return (
      <Page title="Import">
        <div className="plate space-y-4">
          <p role="status" className="headword text-4xl">
            Saved {progress.done} of {progress.total}
          </p>
          <div className="h-1 overflow-hidden rounded-full bg-white/20" aria-hidden>
            <div className="h-full bg-white" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
          </div>
          <p className="text-sm text-lilac">Keep this page open and your screen on until it finishes.</p>
        </div>
        <button type="button" className="btn-soft w-full" onClick={() => (stop.current = true)}>Stop</button>
      </Page>
    );
  }

  if (result) {
    const retry = [...result.failed.map((item) => item.row), ...result.left];
    return (
      <Page title="Import">
        <div className="plate">
          <p role="status" className="headword text-5xl">
            {result.added} {result.added === 1 ? "word" : "words"} saved
          </p>
          {result.skipped > 0 && <p className="mt-4 text-sm text-lilac">{result.skipped} you already had.</p>}
          {waiting > 0 && (
            <p className="mt-4 text-sm text-lilac">
              Adding example sentences, {waiting} to go. If you leave this page, you can add the rest from each word’s page.
            </p>
          )}
          {result.left.length > 0 && <p className="mt-4 text-sm text-lilac">Stopped with {result.left.length} still to save.</p>}
        </div>
        {result.failed.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-serif text-2xl">Not saved</h2>
            <p className="text-sm text-muted">Add these yourself, or try again if the dictionary was not responding. Each link opens in a new tab, so this list stays.</p>
            <ul className="sheet divide-y divide-line px-5 sm:px-7">
              {result.failed.map(({ row, reason }) => (
                <li key={row.id} className="py-3.5">
                  <Link href={`/words/new?term=${encodeURIComponent(row.term)}`} target="_blank" className="link font-serif text-xl">{row.term}</Link>
                  <p className="text-sm text-muted">{reason}</p>
                </li>
              ))}
            </ul>
          </section>
        )}
        <div className="flex flex-col gap-2 sm:flex-row">
          {retry.length > 0 && <button type="button" className="btn flex-1" onClick={() => save(retry)}>Try {retry.length} again</button>}
          <Link href="/" className={`flex-1 ${retry.length ? "btn-soft" : "btn"}`}>See your words</Link>
          <button type="button" className="btn-soft flex-1" onClick={restart}>Import more</button>
        </div>
      </Page>
    );
  }

  if (rows) {
    const chosen = rows.filter((row) => row.checked && row.term.trim());
    return (
      <Page title="Check the list" aside={`${chosen.length} of ${rows.length} selected`}>
        <p className="text-sm text-muted">
          Fix any spelling and untick what you don’t want.
          {already > 0 && ` ${already} you already have ${already === 1 ? "is" : "are"} left out.`}
          {ignored > 0 && ` ${ignored} ${ignored === 1 ? "line or link" : "lines or links"} had no word to take.`}
        </p>
        <ul className="sheet divide-y divide-line px-4 sm:px-6">
          {rows.map((row) => (
            <li key={row.id} className="flex items-start gap-3 py-2.5">
              <input
                type="checkbox"
                className="mt-2.5 size-5 shrink-0 accent-plum"
                checked={row.checked}
                onChange={(e) => change(row.id, { checked: e.target.checked })}
                aria-label={`Save ${row.term}`}
              />
              <div className="min-w-0 flex-1">
                <input
                  className={`w-full rounded-lg border border-transparent bg-transparent px-2 py-1 font-serif text-xl hover:border-line focus:border-plum ${row.checked ? "" : "text-faint"}`}
                  value={row.term}
                  onChange={(e) => change(row.id, { term: e.target.value.toLowerCase() })}
                  aria-label="Word or phrase"
                  autoCapitalize="none"
                  maxLength={100}
                />
                {row.definition && <p className="px-2 text-sm break-words text-muted">{row.definition}</p>}
              </div>
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-2 sm:flex-row">
          <button type="button" className="btn flex-1" onClick={() => save(chosen)} disabled={!chosen.length}>
            Save {chosen.length} {chosen.length === 1 ? "word" : "words"}
          </button>
          <button type="button" className="btn-soft" onClick={() => setRows(undefined)}>Back</button>
        </div>
      </Page>
    );
  }

  return (
    <Page title="Import">
      <div className="space-y-2 text-[0.95rem] text-muted">
        <p>Paste your notes, one word or phrase on each line. To keep your own meaning, write it as “word - meaning”.</p>
        <p>You can also paste links to your search tabs. In Chrome on Android, open the tab switcher, select the tabs, then share them.</p>
      </div>
      <form onSubmit={read} className="space-y-3">
        <textarea
          id="import"
          className="field font-serif text-lg!"
          rows={10}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={"ephemeral\nlucid - easy to understand\nhttps://www.google.com/search?q=meaning+of+serendipity"}
          aria-label="Notes or links to import"
          autoCapitalize="none"
          required
        />
        {error && <p role="alert" className="text-bad">{error}</p>}
        <button className="btn w-full" disabled={!text.trim()}>Find words</button>
      </form>
    </Page>
  );
}
