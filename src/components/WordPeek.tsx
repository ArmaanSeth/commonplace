"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import type { Word } from "@/lib/types";
import { Familiarity } from "./Familiarity";
import { Senses } from "./Senses";

/** A quick look at a word's meanings and examples, without leaving the list. */
export function WordPeek({ word, onClose, onOpen }: { word?: Word; onClose: () => void; onOpen: (word: Word) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (word && !dialog.current?.open) dialog.current?.showModal();
    if (!word) dialog.current?.close();
  }, [word]);

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      // A tap outside the panel lands on the dialog itself.
      onClick={(event) => event.target === dialog.current && dialog.current.close()}
      aria-label={word?.term}
      className="m-auto max-h-[85dvh] w-[min(36rem,calc(100%-2rem))] max-w-none overflow-y-auto overscroll-contain rounded-3xl bg-paper p-0 text-ink backdrop:bg-ink/40 max-sm:mb-0 max-sm:w-full max-sm:rounded-b-none"
    >
      {word && (
        <div className="space-y-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5">
          <div className="plate py-6! sm:py-7!">
            <h2 className="headword text-5xl">{word.term}</h2>
            <p className="mt-3 text-sm text-lilac">
              <Familiarity word={word} showLabel />
            </p>
          </div>
          <Senses meanings={word.meanings} />
          <div className="flex gap-2">
            <Link href={`/words/${word.id}`} className="btn flex-1" onClick={() => onOpen(word)}>Open word</Link>
            <button type="button" className="btn-soft flex-1" onClick={() => dialog.current?.close()}>Close</button>
          </div>
        </div>
      )}
    </dialog>
  );
}
