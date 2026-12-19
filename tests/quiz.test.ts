import { describe, expect, it } from "vitest";
import { availableTypes, buildQuiz, makeQuestion } from "@/lib/quiz/build";
import { gradeAnswer } from "@/lib/quiz/grade";
import { toExamples } from "@/lib/dictionary";
import { MAX_SCORE, MIN_SCORE, nextScore, weight, weightedOrder } from "@/lib/quiz/weight";
import { containsTerm } from "@/lib/text";
import type { Word } from "@/lib/types";

const now = new Date("2026-12-12T12:00:00Z");

const word = (term: string, definition: string, extra: Partial<Word> = {}): Word => ({
  id: term,
  term,
  meanings: [{ partOfSpeech: "adjective", definition, examples: [`It was ${term} indeed.`] }],
  source: null,
  score: 0,
  lookupCount: 0,
  lookupsSinceCorrect: 0,
  correctCount: 0,
  wrongCount: 0,
  lastReviewedAt: now.toISOString(),
  createdAt: now.toISOString(),
  ...extra,
});

const catalogue = [
  word("ephemeral", "lasting a very short time"),
  word("ubiquitous", "found everywhere"),
  word("obsequious", "too eager to please"),
  word("laconic", "using few words"),
  word("frugal", "careful with money"),
];

/** Repeatable random numbers. */
function seeded(seed = 1) {
  return () => (seed = (seed * 48271) % 2147483647) / 2147483647;
}

describe("weighting", () => {
  it("halves on a correct answer and doubles on a wrong one", () => {
    const at = (score: number) => weight(word("a", "b", { score }), now);
    expect(at(1)).toBe(at(0) / 2);
    expect(at(-1)).toBe(at(0) * 2);
  });

  it("stays within limits after long streaks", () => {
    let low = 0;
    let high = 0;
    for (let i = 0; i < 20; i++) {
      low = nextScore(low, false);
      high = nextScore(high, true);
    }
    expect([low, high]).toEqual([MIN_SCORE, MAX_SCORE]);
  });

  it("raises words not reviewed lately and words looked up again", () => {
    const base = weight(word("a", "b"), now);
    expect(weight(word("a", "b", { lastReviewedAt: "2026-11-01T00:00:00Z" }), now)).toBe(base * 3);
    expect(weight(word("a", "b", { lookupsSinceCorrect: 9 }), now)).toBe(base * 2);
  });

  it("picks weak words far more often", () => {
    const random = seeded(7);
    let weakFirst = 0;
    for (let i = 0; i < 2000; i++) {
      if (weightedOrder([-3, 0], (score) => 2 ** -score, random)[0] === -3) weakFirst++;
    }
    // Expected share is 8/9.
    expect(weakFirst / 2000).toBeGreaterThan(0.85);
  });
});

describe("questions", () => {
  it("never repeats a word and uses only saved words as options", () => {
    const quiz = buildQuiz(catalogue, ["word-to-meaning", "meaning-to-word", "fill-blank"], 20, seeded(3), now);
    expect(quiz).toHaveLength(catalogue.length);
    expect(new Set(quiz.map((q) => q.wordId)).size).toBe(quiz.length);
    const saved = new Set([...catalogue.map((w) => w.term), ...catalogue.map((w) => w.meanings[0].definition)]);
    for (const question of quiz) {
      expect(new Set(question.options).size).toBe(4);
      expect(question.options!.every((option) => saved.has(option))).toBe(true);
      const answer = question.type === "word-to-meaning" ? question.meanings[0].definition : question.term;
      expect(question.options![question.answerIndex!]).toBe(answer);
    }
  });

  it("only uses the chosen types", () => {
    const quiz = buildQuiz(catalogue, ["meaning-to-word"], 3, seeded(), now);
    expect(quiz.map((q) => q.type)).toEqual(["meaning-to-word", "meaning-to-word", "meaning-to-word"]);
  });

  it("needs four words for multiple choice but one for typed answers", () => {
    expect(availableTypes(catalogue.slice(0, 3))).toEqual(["type-meaning"]);
    expect(availableTypes(catalogue)).toHaveLength(4);
  });

  it("never offers a synonym with the same meaning as a wrong option", () => {
    const twin = word("fleeting", "Lasting a very short time.");
    for (let seed = 1; seed < 30; seed++) {
      const question = makeQuestion(catalogue[0], "meaning-to-word", [...catalogue, twin], seeded(seed))!;
      expect(question.options).not.toContain("fleeting");
    }
  });

  it("hides the word, including inflected forms", () => {
    const target = word("mitigate", "to mitigate is to lessen", {
      meanings: [{ partOfSpeech: "verb", definition: "lessen", examples: ["They are mitigating the damage."] }],
    });
    const question = makeQuestion(target, "fill-blank", [...catalogue, target], seeded())!;
    expect(question.prompt).toBe("They are _____ the damage.");
    expect(containsTerm("an immitigable loss", "mitigate")).toBe(false);
  });
});

describe("example sentences", () => {
  it("keeps short sentences that use the word", () => {
    const texts = ["Life is very ephemeral.", "Ephemeral.", "Nothing to do with it at all.", "Fame can be ephemeral and fickle."];
    expect(toExamples(texts.map((text) => ({ text })), "ephemeral")).toEqual(["Life is very ephemeral.", "Fame can be ephemeral and fickle."]);
  });
});

describe("grading with Gemini", () => {
  const input = { term: "frugal", meanings: catalogue[4].meanings, answer: "not wasteful" };
  const reply = (status: number, body: unknown) =>
    (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;

  it("sends the key in a header, never in the address", async () => {
    let seen: [string, RequestInit] | undefined;
    const request = (async (url: string, init: RequestInit) => {
      seen = [url, init];
      const text = JSON.stringify({ verdict: "close", explanation: " It is about money. " });
      return Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
    }) as unknown as typeof fetch;
    expect(await gradeAnswer("test-key", input, request)).toEqual({ verdict: "close", explanation: "It is about money." });
    expect(seen![0]).not.toContain("test-key");
    expect(seen![1].headers).toMatchObject({ "x-goog-api-key": "test-key" });
  });

  it("explains failures in plain words", async () => {
    await expect(gradeAnswer("k", input, reply(429, {}))).rejects.toThrow("limit");
    await expect(gradeAnswer("k", input, reply(400, { error: { details: [{ reason: "API_KEY_INVALID" }] } }))).rejects.toThrow("rejected your API key");
    await expect(gradeAnswer("k", input, reply(200, { candidates: [] }))).rejects.toThrow("couldn't be read");
  });
});

describe("notes under options", () => {
  it("pair each option with its word or meaning", () => {
    const meaningOf = new Map(catalogue.map((w) => [w.term, w.meanings[0].definition]));
    for (const type of ["word-to-meaning", "meaning-to-word", "fill-blank"] as const) {
      const question = makeQuestion(catalogue[0], type, catalogue, seeded())!;
      question.options!.forEach((option, i) => {
        const note = question.notes![i];
        if (type === "word-to-meaning") expect(meaningOf.get(note)).toBe(option);
        else expect(note).toBe(meaningOf.get(option));
      });
    }
  });
});
