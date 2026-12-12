"use client";

import { useState } from "react";
import { readKey } from "@/lib/gemini-key";
import type { Question } from "@/lib/quiz/build";
import { gradeAnswer, type Grade } from "@/lib/quiz/grade";
import { containsTerm } from "@/lib/text";
import { Senses } from "./Senses";

const headlines = { correct: "Correct.", close: "Not quite.", wrong: "Incorrect." };

export function TypedAnswer({ question, userId, saving, saveError, onNext, onSkip }: {
  question: Question;
  userId: string;
  saving: boolean;
  saveError: string;
  onNext: (correct: boolean) => void;
  onSkip: () => void;
}) {
  const [answer, setAnswer] = useState("");
  const [grade, setGrade] = useState<Grade>();
  const [counted, setCounted] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");

  async function check(event: React.FormEvent) {
    event.preventDefault();
    if (containsTerm(answer, question.term)) return setError("Explain it without using the word itself.");
    setError("");
    setChecking(true);
    try {
      const result = await gradeAnswer(readKey(userId), {
        term: question.term,
        meanings: question.meanings,
        answer: answer.trim(),
      });
      setGrade(result);
      setCounted(result.verdict === "correct");
    } catch (caught) {
      setError((caught as Error).message);
    }
    setChecking(false);
  }

  return (
    <div className="space-y-4">
      <form onSubmit={check} className="space-y-3">
        <textarea
          id="answer"
          className="field font-serif text-xl!"
          rows={3}
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          placeholder="The meaning, in your own words"
          aria-label="Your meaning"
          maxLength={1000}
          readOnly={Boolean(grade)}
          required
        />
        {error && <p role="alert" className="text-bad">{error}</p>}
        {!grade && (
          <>
            <button className="btn w-full" disabled={checking || !answer.trim()}>
              {checking ? "Checking…" : "Check answer"}
            </button>
            <button type="button" className="link" onClick={onSkip}>Skip this word</button>
          </>
        )}
      </form>

      {grade && (
        <>
          <div role="status" className="space-y-2">
            <p className={`text-xl font-semibold ${grade.verdict === "correct" ? "text-good" : "text-bad"}`}>
              {headlines[grade.verdict]}
            </p>
            {grade.verdict === "close" && grade.explanation && <p>{grade.explanation}</p>}
          </div>
          {grade.verdict !== "correct" && <Senses meanings={question.meanings} />}
          <button className="link" onClick={() => setCounted(!counted)}>
            {counted ? "Counted as right. Count it as wrong instead" : "Counted as wrong. Count it as right instead"}
          </button>
          {saveError && <p role="alert" className="text-bad">Your answer isn’t saved yet: {saveError}</p>}
          <button className="btn w-full" onClick={() => onNext(counted)} disabled={saving}>
            {saveError ? "Retry" : "Next"}
          </button>
        </>
      )}
    </div>
  );
}
