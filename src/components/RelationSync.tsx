"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import { fetchRelated } from "@/lib/dictionary";

// A few at a time: the sources are free and limit each address.
const AT_ONCE = 4;
const PAUSE_AFTER_REFUSAL = 30_000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Links related words without being asked. Each word not yet checked is looked up once (dictionary
 * and Datamuse) from this browser, and the server links it to matching words in both directions.
 * Keeps going across pages, and picks up new words as they are saved.
 */
export function RelationSync({ words }: { words: { id: string; term: string }[] }) {
  const router = useRouter();
  const queue = useRef<{ id: string; term: string }[]>([]);
  const seen = useRef(new Set<string>());
  const busy = useRef(0);
  const [left, setLeft] = useState(0);
  const show = () => setLeft(queue.current.length + busy.current);

  // New words arrive here whenever the page refreshes after a save.
  useEffect(() => {
    for (const word of words)
      if (!seen.current.has(word.id)) {
        seen.current.add(word.id);
        queue.current.push(word);
      }
    show();
  }, [words]);

  // One set of workers for as long as the app is open.
  useEffect(() => {
    let stopped = false;
    let linked = 0;
    async function work() {
      while (!stopped) {
        const word = queue.current.shift();
        if (!word) {
          // Show new links once a batch is done, not after every word.
          if (linked && !busy.current) {
            linked = 0;
            router.refresh();
          }
          await sleep(2000);
          continue;
        }
        busy.current++;
        show();
        const relations = await fetchRelated(word.term);
        if (relations) {
          const result = await api<{ linked: number }>(`/api/words/${word.id}/relations`, "POST", relations).catch(() => null);
          linked += result?.linked ?? 0;
        }
        busy.current--;
        if (!relations) {
          // Refused or offline: try it again after a pause.
          queue.current.push(word);
          show();
          await sleep(PAUSE_AFTER_REFUSAL);
        }
        show();
      }
    }
    for (let i = 0; i < AT_ONCE; i++) work();
    return () => void (stopped = true);
  }, [router]);

  if (left < 1) return null;
  return (
    <p role="status" className="pointer-events-none fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 mx-auto w-fit rounded-full bg-ink/85 px-4 py-1.5 text-sm text-white sm:bottom-5">
      Linking related words, {left} to go
    </p>
  );
}
