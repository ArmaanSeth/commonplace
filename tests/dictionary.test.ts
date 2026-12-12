import { afterEach, describe, expect, it, vi } from "vitest";
import { lookUp } from "@/lib/dictionary";

const wiktionary = {
  en: [
    {
      partOfSpeech: "Adjective",
      definitions: [
        { definition: "" },
        { definition: '<style>.x{}</style><a href="/wiki/clear">Clear</a>; easily understood.<ol><li>sub</li></ol>', examples: ["a <b>lucid</b> account &amp; more"] },
      ],
    },
    { partOfSpeech: "Verb", definitions: [{ definition: "To shine.", examples: ["(Can we add an example for this sense?)"] }] },
  ],
};

/** Answers for the first and second source, in turn. */
function answer(first: Response | Error, second: Response) {
  const fetch = vi.fn(async (url: string) => {
    const reply = url.includes("dictionaryapi") ? first : second;
    if (reply instanceof Error) throw reply;
    return reply;
  });
  vi.stubGlobal("fetch", fetch);
  vi.spyOn(console, "warn").mockImplementation(() => {});
}

const look = () => lookUp("lucid", { withSentences: false });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("looking a word up", () => {
  it("uses Wiktionary when the first source fails", async () => {
    for (const failure of [new Error("timed out"), new Response("", { status: 429 })]) {
      answer(failure, Response.json(wiktionary));
      expect(await look()).toEqual([
        { partOfSpeech: "adjective", definition: "Clear; easily understood.", examples: ["a lucid account & more"] },
        { partOfSpeech: "verb", definition: "To shine.", examples: [] },
      ]);
    }
  });

  it("tells a missing word apart from services being down", async () => {
    answer(new Response("", { status: 404 }), new Response("", { status: 404 }));
    await expect(look()).rejects.toMatchObject({ status: 404 });
    answer(new Error("down"), new Response("", { status: 503 }));
    await expect(look()).rejects.toMatchObject({ status: 502 });
  });
});
