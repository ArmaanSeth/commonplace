import { describe, expect, it } from "vitest";
import { parseImport } from "@/lib/import";

const terms = (text: string) => parseImport(text).found.map((item) => item.term);

describe("reading pasted notes", () => {
  it("takes one word or phrase per line, with or without bullets", () => {
    expect(terms("Ephemeral\n• lucid\n2. break the ice\n\n- solace.")).toEqual(["ephemeral", "lucid", "break the ice", "solace"]);
  });

  it("keeps a meaning written beside the word", () => {
    expect(parseImport("Lucid - easy to understand\nwane: get weaker").found).toEqual([
      { term: "lucid", definition: "easy to understand", likely: true },
      { term: "wane", definition: "get weaker", likely: true },
    ]);
  });

  it("splits short comma lists and leaves out sentences", () => {
    const { found, ignored } = parseImport("lucid, wane, zeal\nremember to buy milk on the way home today");
    expect(found.map((item) => item.term)).toEqual(["lucid", "wane", "zeal"]);
    expect(ignored).toBe(1);
  });
});

describe("reading shared tabs", () => {
  it("takes the word from search links", () => {
    expect(
      terms(
        [
          "https://www.google.com/search?q=meaning+of+serendipity&client=ms-android",
          "https://www.google.co.in/search?q=Obdurate+meaning+in+hindi",
          "google.com/search?q=what+does+laconic+mean",
          "https://duckduckgo.com/?q=define%20quell",
        ].join("\n"),
      ),
    ).toEqual(["serendipity", "obdurate", "laconic", "quell"]);
  });

  it("takes the word from dictionary links", () => {
    expect(
      terms(
        "https://www.merriam-webster.com/dictionary/ad%20hoc https://dictionary.cambridge.org/dictionary/english/break-the-ice\nhttps://www.oxfordlearnersdictionaries.com/definition/english/wane_1",
      ),
    ).toEqual(["ad hoc", "break the ice", "wane"]);
  });

  it("ignores other pages and doubts longer searches", () => {
    const { found, ignored } = parseImport("https://www.youtube.com/watch?v=abc\nhttps://www.google.com/search?q=weather+delhi");
    expect(found).toEqual([{ term: "weather delhi", definition: "", likely: false }]);
    expect(ignored).toBe(1);
  });

  it("lists a word once", () => {
    expect(terms("lucid - clear\nhttps://www.google.com/search?q=lucid+meaning")).toEqual(["lucid"]);
  });
});
