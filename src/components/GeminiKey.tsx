"use client";

import { useEffect, useState } from "react";
import { readKey, writeKey } from "@/lib/gemini-key";

export function GeminiKey({ userId }: { userId: string }) {
  const [saved, setSaved] = useState<boolean>();
  const [draft, setDraft] = useState("");

  useEffect(() => setSaved(Boolean(readKey(userId))), [userId]);

  function store(key: string) {
    writeKey(userId, key);
    setSaved(Boolean(key));
    setDraft("");
  }

  return (
    <section className="space-y-3 p-5 sm:p-7">
      <h2 className="font-serif text-2xl">Gemini API key</h2>
      <p className="text-[0.95rem] text-muted">
        Needed only for the “Type the meaning” quiz. Get a key at{" "}
        <a className="link" href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
          Google AI Studio
        </a>
        .
      </p>
      {saved ? (
        <div className="flex items-center justify-between gap-3">
          <p>A key is saved in this browser.</p>
          <button className="link text-bad!" onClick={() => store("")}>Remove key</button>
        </div>
      ) : (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); store(draft.trim()); }}>
          <input
            id="gemini-key"
            className="field"
            type="password"
            autoComplete="off"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Paste your key"
            aria-label="Gemini API key"
          />
          <button className="btn shrink-0" disabled={saved === undefined || !draft.trim()}>Save key</button>
        </form>
      )}
      <p className="text-sm text-muted">
        The key stays in this browser and is removed when you sign out. When you take that quiz, the word, its saved
        meaning and your answer go straight to Google. On Google’s free tier, Google may use them to improve its products.
      </p>
    </section>
  );
}
