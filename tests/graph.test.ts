import { describe, expect, it } from "vitest";
import { toRelated } from "@/lib/dictionary";
import { GLOBAL, RADIUS, createSim, settle, visible } from "@/lib/force";
import type { Link } from "@/lib/types";

const termOf = new Map(["big", "large", "huge", "small", "tiny", "minute", "vast"].map((t) => [t, t]));
const links: Link[] = [
  { a: "big", b: "large", kind: "similar" },
  { a: "huge", b: "large", kind: "similar" },
  { a: "big", b: "small", kind: "opposite" },
  { a: "small", b: "tiny", kind: "similar" },
  { a: "minute", b: "tiny", kind: "similar" },
];

const center = (expanded: string[]) => visible(expanded, links);

describe("visible words", () => {
  it("shows the expanded words and their links", () => {
    expect([...center(["big"])].sort()).toEqual(["big", "large", "small"]);
    expect([...center(["big", "small"])].sort()).toEqual(["big", "large", "small", "tiny"]);
  });
});

describe("simulation", () => {
  it("settles with circles apart, the centre in the middle, opposites further than similar words", () => {
    const sim = settle(createSim("big", center(["big", "small", "large", "tiny"]), links, termOf));
    const at = (id: string) => sim.nodes.find((n) => n.id === id)!;
    const gap = (a: string, b: string) => Math.hypot(at(a).x - at(b).x, at(a).y - at(b).y);
    expect(Math.hypot(at("big").x, at("big").y)).toBeLessThan(40);
    for (const a of sim.nodes) for (const b of sim.nodes) if (a !== b) expect(gap(a.id, b.id), `${a.id} ${b.id}`).toBeGreaterThan(2 * RADIUS.word);
    expect(gap("big", "small")).toBeGreaterThan(gap("big", "large"));
  });

  it("keeps words in place and puts new ones beside their link", () => {
    const first = settle(createSim("big", center(["big"]), links, termOf));
    const second = createSim("big", center(["big", "small"]), links, termOf, first);
    const at = (sim: typeof first, id: string) => sim.nodes.find((n) => n.id === id)!;
    expect(at(second, "large").x).toBe(at(first, "large").x);
    expect(Math.hypot(at(second, "tiny").x - at(first, "small").x, at(second, "tiny").y - at(first, "small").y)).toBeLessThan(80);
  });
});

describe("dictionary relations", () => {
  it("collects synonyms and antonyms from every level", () => {
    expect(
      toRelated([{ meanings: [{ synonyms: ["Large"], antonyms: ["small"], definitions: [{ synonyms: ["huge", "large"], antonyms: [] }] }] }]),
    ).toEqual({ similar: ["large", "huge"], opposite: ["small"] });
  });
});

describe("all-words graph", () => {
  it("draws linked words closer together than unlinked ones, and stays quick with hundreds", () => {
    const many = new Map(Array.from({ length: 400 }, (_, i) => [`w${i}`, `w${i}`]));
    const groups: Link[] = Array.from({ length: 150 }, (_, i) => ({ a: `w${i}`, b: `w${i + 1 - (i % 3 === 2 ? 3 : 0)}`, kind: "similar" }));
    const started = performance.now();
    const sim = settle(createSim("", new Set(many.keys()), groups, many, undefined, 3), GLOBAL, 300);
    expect(performance.now() - started).toBeLessThan(4000);
    const at = new Map(sim.nodes.map((n) => [n.id, n]));
    const gap = (a: string, b: string) => Math.hypot(at.get(a)!.x - at.get(b)!.x, at.get(a)!.y - at.get(b)!.y, at.get(a)!.z - at.get(b)!.z);
    expect(sim.nodes.some((n) => Math.abs(n.z) > 50)).toBe(true);
    const linked = groups.map((l) => gap(l.a, l.b));
    const apart = Array.from({ length: 100 }, (_, i) => gap(`w${i * 3}`, `w${399 - i}`));
    const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
    expect(mean(linked) * 3).toBeLessThan(mean(apart));
  });
});
