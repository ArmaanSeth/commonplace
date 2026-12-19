"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/client";
import { lookUp as findMeanings } from "@/lib/dictionary";
import { normalizeTerm } from "@/lib/text";
import type { Meaning, Word } from "@/lib/types";

// Examples are edited as one line each in a textarea.
// `auto` marks meanings filled from the dictionary and not edited since.
type Draft = { partOfSpeech: string; definition: string; examples: string; auto?: boolean };

const blank: Draft = { partOfSpeech: "", definition: "", examples: "" };
const toDraft = (m: Meaning): Draft => ({ ...m, examples: m.examples.join("\n") });
const parts = ["noun", "verb", "adjective", "adverb", "phrase"];

/**
 * Without a word: look a word up, then save it. With a word: edit it.
 * `saved` lists words already in the catalogue, so looking one up again opens it.
 */
export function WordForm({ word, initialTerm = "", saved = [] }: {
  word?: Word;
  initialTerm?: string;
  saved?: { id: string; term: string }[];
}) {
  const router = useRouter();
  const [term, setTerm] = useState(word?.term ?? initialTerm.toLowerCase());
  // A new word shows only the search box until it has been looked up.
  const [open, setOpen] = useState(Boolean(word));
  const [source, setSource] = useState(word?.source ?? "");
  const [meanings, setMeanings] = useState<Draft[]>(word?.meanings.map(toDraft) ?? [blank]);
  const [busy, setBusy] = useState(false);
  const [looking, setLooking] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [existingId, setExistingId] = useState<string>();

  const edit = (index: number, change: Partial<Draft>) =>
    setMeanings((list) => list.map((m, i) => (i === index ? { ...m, ...change, auto: false } : m)));

  function report(caught: unknown) {
    setError(caught instanceof Error ? caught.message : "Something went wrong.");
    setExistingId(caught instanceof ApiError ? caught.body.existingId : undefined);
  }

  // Only the latest lookup may fill the form.
  const latest = useRef(0);
  const typed = (list: Draft[]) => list.filter((m) => !m.auto && m.definition.trim());

  async function lookUp() {
    if (!term.trim()) return;
    const request = ++latest.current;
    const known = !word && saved.find((entry) => entry.term === normalizeTerm(term));
    if (known) {
      setLooking(true);
      await api(`/api/words/${known.id}/lookup`, "POST").catch(() => {});
      router.push(`/words/${known.id}`);
      router.refresh();
      return;
    }
    setLooking(true);
    setError("");
    setMessage("");
    try {
      const found = await findMeanings(normalizeTerm(term));
      if (request !== latest.current) return;
      // Keep what the person typed; replace what an earlier lookup filled in.
      setMeanings((list) => [...typed(list), ...found.map((m) => ({ ...toDraft(m), auto: true }))].slice(0, 10));
      setMessage("Filled from the dictionary. Edit or remove anything you don't want.");
    } catch (caught) {
      if (request !== latest.current) return;
      setMeanings((list) => (typed(list).length ? typed(list) : [blank]));
      report(caught);
    }
    setOpen(true);
    setLooking(false);
  }

  // Arriving from a search with a word: look it up straight away, once.
  const started = useRef(false);
  useEffect(() => {
    if (word || !initialTerm || started.current) return;
    started.current = true;
    lookUp();
  });

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!open) return lookUp();
    setBusy(true);
    setError("");
    setMessage("");
    const body = {
      term,
      source,
      meanings: meanings.map(({ partOfSpeech, definition, examples }) => ({ partOfSpeech, definition, examples: examples.split("\n") })),
    };
    try {
      if (word) {
        await api(`/api/words/${word.id}`, "PUT", body);
        setMessage("Saved.");
        setExistingId(undefined);
        router.refresh();
      } else {
        await api("/api/words", "POST", body);
        router.push("/");
        router.refresh();
        return;
      }
    } catch (caught) {
      report(caught);
    }
    setBusy(false);
  }

  async function remove() {
    if (!confirm(`Delete “${word!.term}”? This can't be undone.`)) return;
    setBusy(true);
    try {
      await api(`/api/words/${word!.id}`, "DELETE");
      router.push("/");
      router.refresh();
    } catch (caught) {
      report(caught);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="flex gap-2">
        <input
          id="term"
          className="field rounded-full! px-6! font-serif text-2xl!"
          value={term}
          onChange={(e) => {
            setTerm(e.target.value.toLowerCase());
            if (!word) setOpen(false);
          }}
          placeholder="Word or phrase"
          aria-label="Word or phrase"
          autoCapitalize="none"
          maxLength={100}
          required
        />
        <button type="button" className={`${open ? "btn-soft" : "btn"} shrink-0`} onClick={lookUp} disabled={looking || !term.trim()}>
          {looking ? "Looking…" : "Look up"}
        </button>
      </div>

      {!open && (
        <button type="button" className="link" onClick={() => setOpen(true)} disabled={!term.trim()}>
          Write the meaning myself
        </button>
      )}

      {open && meanings.map((meaning, index) => (
        <fieldset key={index} className="sheet space-y-2.5 p-3 sm:p-4">
          <div className="flex items-center gap-3">
            <input
              className="field"
              list="parts"
              value={meaning.partOfSpeech}
              onChange={(e) => edit(index, { partOfSpeech: e.target.value })}
              placeholder="Part of speech (optional)"
              aria-label="Part of speech"
              maxLength={40}
            />
            {meanings.length > 1 && (
              <button type="button" className="link shrink-0 pr-1 text-bad!" onClick={() => setMeanings((list) => list.filter((_, i) => i !== index))}>
                Remove
              </button>
            )}
          </div>
          <textarea
            className="field font-serif text-lg!"
            rows={2}
            value={meaning.definition}
            onChange={(e) => edit(index, { definition: e.target.value })}
            placeholder="Meaning"
            aria-label="Meaning"
            maxLength={1000}
            required
          />
          <textarea
            className="field font-serif text-lg! italic"
            rows={2}
            value={meaning.examples}
            onChange={(e) => edit(index, { examples: e.target.value })}
            placeholder="Example sentences, one per line (optional)"
            aria-label="Examples"
          />
        </fieldset>
      ))}
      <datalist id="parts">
        {parts.map((part) => <option key={part} value={part} />)}
      </datalist>

      {open && meanings.length < 10 && (
        <button type="button" className="link" onClick={() => setMeanings((list) => [...list, blank])}>
          Add another meaning
        </button>
      )}

      {open && <input
        className="field"
        value={source}
        onChange={(e) => setSource(e.target.value)}
        placeholder="Where you met it: book, film… (optional)"
        aria-label="Source"
        maxLength={200}
      />}

      {error && (
        <p role="alert" className="text-bad">
          {error}{" "}
          {existingId && <Link href={`/words/${existingId}`} className="underline">Open it</Link>}
        </p>
      )}
      {message && <p role="status" className="text-good">{message}</p>}

      {open && <button className="btn w-full" disabled={busy}>Save word</button>}
      {word && (
        <button type="button" className="link mx-auto block text-bad!" onClick={remove} disabled={busy}>
          Delete word
        </button>
      )}
    </form>
  );
}
