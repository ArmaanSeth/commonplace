"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/client";
import { dailyWord, type Daily } from "@/lib/daily";
import { normalizeTerm } from "@/lib/text";
import { Page } from "./Masthead";
import { Senses } from "./Senses";

const format = (date: Date) => date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

export function DailyWord({ saved }: { saved: { id: string; term: string }[] }) {
  const router = useRouter();
  // Only the browser knows the reader's date, so the words are picked after loading.
  const [week, setWeek] = useState<(Daily & { date: Date })[]>([]);
  const [shown, setShown] = useState(0);
  const [added, setAdded] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setWeek(
      Array.from({ length: 7 }, (_, ago) => {
        const date = new Date();
        date.setDate(date.getDate() - ago);
        return { date, ...dailyWord(date) };
      }),
    );
  }, []);

  const word = week[shown];
  if (!word) return <Page title="Word of the day">{null}</Page>;

  const savedId = added[word.term] ?? saved.find((entry) => normalizeTerm(entry.term) === word.term)?.id;

  async function save() {
    const { term, meaning } = week[shown];
    setBusy(true);
    setError("");
    try {
      const { id } = await api<{ id: string }>("/api/words", "POST", { term, meanings: [meaning], source: "Word of the day" });
      setAdded((list) => ({ ...list, [term]: id }));
      router.refresh();
    } catch (caught) {
      // Saved in the meantime, for example in another tab.
      const existing = caught instanceof ApiError ? caught.body.existingId : undefined;
      if (existing) setAdded((list) => ({ ...list, [term]: existing }));
      else setError((caught as Error).message);
    }
    setBusy(false);
  }

  function show(index: number) {
    setShown(index);
    setError("");
    window.scrollTo({ top: 0 });
  }

  return (
    <Page title="Word of the day">
      <article className="space-y-5">
        <div className="plate">
          <p className="mb-4 text-sm text-lilac">{format(word.date)}</p>
          <h2 className="headword text-5xl sm:text-7xl">{word.term}</h2>
        </div>
        <Senses meanings={[word.meaning]} />
        {error && <p role="alert" className="text-bad">{error}</p>}
        {savedId ? (
          <p role="status" className="text-good">
            In your words. <Link href={`/words/${savedId}`} className="link">Open it</Link>
          </p>
        ) : (
          <button className="btn w-full" onClick={save} disabled={busy}>Save to my words</button>
        )}
      </article>

      <section className="space-y-3 pt-4">
        <h2 className="font-serif text-2xl">This past week</h2>
        <ul className="sheet divide-y divide-line overflow-hidden">
          {week.map((entry, index) => (
            <li key={entry.term}>
              <button
                type="button"
                aria-current={index === shown || undefined}
                onClick={() => show(index)}
                className="flex w-full cursor-pointer items-baseline justify-between gap-4 px-5 py-3.5 text-left hover:bg-wash focus-visible:-outline-offset-2 aria-current:bg-wash sm:px-7"
              >
                <span className="min-w-0 font-serif text-xl break-words">{entry.term}</span>
                <span className="shrink-0 text-sm text-muted">{index === 0 ? "Today" : format(entry.date).split(" ")[0].replace(",", "")}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </Page>
  );
}
