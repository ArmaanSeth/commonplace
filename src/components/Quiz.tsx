"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { readKey } from "@/lib/gemini-key";
import type { Question } from "@/lib/quiz/build";
import type { Preferences, QuizType } from "@/lib/types";
import { Page } from "./Masthead";
import { Streak } from "./Streak";
import { TypedAnswer } from "./TypedAnswer";

const types: Record<QuizType, { label: string; hint: string }> = {
  "word-to-meaning": { label: "Word to meaning", hint: "Pick 1 of 4 meanings" },
  "meaning-to-word": { label: "Meaning to word", hint: "Pick 1 of 4 words" },
  "fill-blank": { label: "Fill the blank", hint: "Complete your own example sentences" },
  "type-meaning": { label: "Type the meaning", hint: "Gemini checks what you write" },
};

const instructions: Record<QuizType, string> = {
  "word-to-meaning": "What does it mean?",
  "meaning-to-word": "Which word is this?",
  "fill-blank": "Which word fills the blank?",
  "type-meaning": "What does it mean? Write it in your own words.",
};

/** `correct` is undefined for a skipped question. */
type Result = { question: Question; correct?: boolean };

export function Quiz({ userId, available, preferences, wordCount }: {
  userId: string;
  available: QuizType[];
  preferences: Preferences;
  wordCount: number;
}) {
  const [hasKey, setHasKey] = useState(false);
  const [chosen, setChosen] = useState(preferences.quizTypes);
  const [count, setCount] = useState(preferences.questionCount);
  const [questions, setQuestions] = useState<Question[]>();
  const [results, setResults] = useState<Result[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => setHasKey(Boolean(readKey(userId))), [userId]);

  const usable = (type: QuizType) => available.includes(type) && (type !== "type-meaning" || hasKey);
  const selected = chosen.filter(usable);
  const toggle = (type: QuizType) =>
    setChosen((list) => (list.includes(type) ? list.filter((t) => t !== type) : [...list, type]));

  function locked(type: QuizType) {
    if (type === "type-meaning" && !hasKey && wordCount) {
      return <>Needs your Gemini key. <Link href="/account" className="link">Add it in Account</Link></>;
    }
    if (wordCount < 4) return `Unlocks at 4 words. You have ${wordCount}.`;
    return "Needs an example sentence that uses the word.";
  }

  async function start() {
    setBusy(true);
    setError("");
    try {
      setQuestions(await api<Question[]>("/api/quiz", "POST", { quizTypes: selected, questionCount: count }));
      setResults([]);
    } catch (caught) {
      setError((caught as Error).message);
    }
    setBusy(false);
  }

  if (!wordCount) {
    return (
      <Page title="Quiz">
        <div className="plate space-y-4">
          <h2 className="headword text-4xl">Nothing to quiz yet</h2>
          <p className="max-w-sm text-lilac">Look up a few words and your quiz will appear here.</p>
          <Link href="/words/new" className="btn-soft">Look up a word</Link>
        </div>
      </Page>
    );
  }

  if (!questions) {
    return (
      <Page title="Quiz">
        <fieldset>
          <legend className="mb-3 text-sm text-muted">Choose one or more kinds</legend>
          <div className="space-y-2.5">
            {(Object.keys(types) as QuizType[]).map((type) => (
              <div key={type} className={`rounded-2xl border px-5 py-4 ${selected.includes(type) ? "border-plum bg-wash" : usable(type) ? "border-line bg-surface" : "border-dashed border-line"}`}>
                <label className={`flex items-center gap-4 ${usable(type) ? "cursor-pointer" : "text-faint"}`}>
                  <span className="min-w-0 flex-1">
                    <span className="block font-serif text-2xl leading-snug">{types[type].label}</span>
                    {usable(type) && <span className="block text-sm text-muted">{types[type].hint}</span>}
                  </span>
                  <input
                    id={type}
                    type="checkbox"
                    className="size-5 shrink-0 accent-plum"
                    checked={selected.includes(type)}
                    disabled={!usable(type)}
                    onChange={() => toggle(type)}
                  />
                </label>
                {!usable(type) && <p className="mt-1 text-sm text-muted">{locked(type)}</p>}
              </div>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-muted">Questions</span>
          <div role="group" aria-label="Number of questions" className="flex gap-1">
            {[...new Set([5, 10, 20, 30, count])].sort((a, b) => a - b).map((n) => (
              <button key={n} type="button" className="chip" aria-pressed={count === n} onClick={() => setCount(n)}>{n}</button>
            ))}
          </div>
        </div>
        {error && <p role="alert" className="text-bad">{error}</p>}
        <button className="btn w-full" onClick={start} disabled={busy || !selected.length}>Start quiz</button>
      </Page>
    );
  }

  const question = questions[results.length];

  if (!question) {
    const answered = results.filter((r) => r.correct !== undefined);
    const missed = results.filter((r) => r.correct === false);
    return (
      <Page title="Results">
        <div className="plate">
          <p className="headword text-6xl">{answered.filter((r) => r.correct).length} of {answered.length} right</p>
          {missed.length > 0 && <p className="mt-4 text-sm text-lilac">The ones you missed will come up more often.</p>}
        </div>
        {missed.length > 0 && (
          <ul className="sheet divide-y divide-line px-5 sm:px-7">
            {missed.map(({ question }) => (
              <li key={question.wordId} className="py-4">
                <Link href={`/words/${question.wordId}`} className="font-serif text-2xl hover:text-plum">{question.term}</Link>
                <p className="text-[0.95rem] text-muted">{question.meanings[0].definition}</p>
              </li>
            ))}
          </ul>
        )}
        <Streak />
        {error && <p role="alert" className="text-bad">{error}</p>}
        <div className="flex flex-col gap-2 sm:flex-row">
          <button className="btn flex-1" onClick={start} disabled={busy}>Another round</button>
          <button className="btn-soft flex-1" onClick={() => setQuestions(undefined)}>Change quiz kinds</button>
        </div>
      </Page>
    );
  }

  return (
    <Page title="Quiz" aside={`${results.length + 1} of ${questions.length}`}>
      <div className="h-1 overflow-hidden rounded-full bg-line" aria-hidden>
        <div className="h-full bg-plum transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${(results.length / questions.length) * 100}%` }} />
      </div>
      <QuestionCard
        key={question.wordId}
        userId={userId}
        question={question}
        onDone={(correct) => setResults((list) => [...list, { question, correct }])}
      />
      <button className="link text-sm" onClick={() => setQuestions(undefined)}>Stop quiz</button>
    </Page>
  );
}

function QuestionCard({ userId, question, onDone }: {
  userId: string;
  question: Question;
  onDone: (correct?: boolean) => void;
}) {
  const [picked, setPicked] = useState<number>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(correct: boolean) {
    setSaving(true);
    setError("");
    try {
      await api("/api/quiz/answer", "POST", { wordId: question.wordId, mode: question.type, correct });
      return true;
    } catch (caught) {
      setError((caught as Error).message);
      return false;
    } finally {
      setSaving(false);
    }
  }

  const correct = picked === question.answerIndex;

  // Multiple choice: the first pick is final and saved at once.
  function choose(index: number) {
    setPicked(index);
    save(index === question.answerIndex);
  }

  async function next() {
    if (error && !(await save(correct))) return;
    onDone(correct);
  }

  return (
    <div className="space-y-4">
      <div className="plate">
        <p className="mb-4 text-sm text-lilac">{instructions[question.type]}</p>
        <p className={question.type === "word-to-meaning" || question.type === "type-meaning" ? "headword text-5xl sm:text-6xl" : "font-serif text-2xl leading-relaxed break-words sm:text-3xl"}>
          {question.prompt}
        </p>
      </div>

      {question.options ? (
        <>
          <ol className="space-y-2.5">
            {question.options.map((option, index) => {
              const answered = picked !== undefined;
              const isAnswer = answered && index === question.answerIndex;
              const isWrong = answered && index === picked && !isAnswer;
              const tone = isAnswer
                ? "border-good bg-good/10 text-good"
                : isWrong
                  ? "border-bad bg-bad/10 text-bad"
                  : "border-line bg-surface enabled:hover:border-plum";
              return (
                <li key={option}>
                  <button
                    className={`flex w-full items-center gap-4 rounded-2xl border px-4 py-3.5 text-left enabled:cursor-pointer ${tone}`}
                    onClick={() => choose(index)}
                    disabled={answered}
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-wash font-serif italic" aria-hidden>
                      {isAnswer ? "✓" : isWrong ? "✗" : "abcd"[index]}
                    </span>
                    <span className="min-w-0">
                      <span className="block font-serif text-xl leading-snug break-words">
                        {option}
                        {isAnswer && <span className="sr-only"> (correct answer)</span>}
                      </span>
                      {answered && question.notes[index] && (
                        <span className={`mt-1 block break-words text-muted ${question.type === "word-to-meaning" ? "font-serif text-lg italic" : "text-sm"}`}>
                          {question.notes[index]}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          {picked !== undefined && (
            <>
              <p role="status" className={`text-lg font-semibold ${correct ? "text-good" : "text-bad"}`}>
                {correct ? "Correct." : question.type === "word-to-meaning" ? "Not quite." : `Not quite. The word is “${question.term}”.`}
              </p>
              {error && <p role="alert" className="text-bad">Your answer isn’t saved yet: {error}</p>}
              <button className="btn w-full" onClick={next} disabled={saving}>{error ? "Retry" : "Next"}</button>
            </>
          )}
        </>
      ) : (
        <TypedAnswer
          question={question}
          userId={userId}
          saving={saving}
          saveError={error}
          onNext={async (right) => {
            if (await save(right)) onDone(right);
          }}
          onSkip={() => onDone(undefined)}
        />
      )}
    </div>
  );
}
