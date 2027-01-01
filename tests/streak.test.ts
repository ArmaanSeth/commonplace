import { beforeAll, describe, expect, it } from "vitest";
import { createEmbeddedDb, type Db } from "@/lib/db/client";
import { activityDays } from "@/lib/db/activity";
import { lookupEvents, reviewEvents, user, words } from "@/lib/db/schema";
import { cleanSelection } from "@/lib/text";
import { computeStreak, localTime, validZone } from "@/lib/streak";

describe("streaks", () => {
  it("counts days in a row up to today", () => {
    const s = computeStreak(["2027-01-01", "2026-12-31", "2026-12-30", "2026-12-20"], "2027-01-01");
    expect(s).toMatchObject({ current: 3, longest: 3, activeToday: true });
  });

  it("stays alive through today until the day is over", () => {
    const s = computeStreak(["2026-12-31", "2026-12-30"], "2027-01-01");
    expect(s).toMatchObject({ current: 2, activeToday: false });
  });

  it("resets after a missed day but remembers the best run", () => {
    const s = computeStreak(["2026-12-28", "2026-12-27", "2026-12-26", "2026-12-25", "2026-12-30"], "2027-01-01");
    expect(s).toMatchObject({ current: 0, longest: 4 });
  });

  it("shows the last seven days, oldest first, across a month end", () => {
    const { week } = computeStreak(["2027-01-01", "2026-12-30"], "2027-01-01");
    expect(week.map((d) => d.day)).toEqual(["2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01"]);
    expect(week.map((d) => d.active)).toEqual([false, false, false, false, true, false, true]);
  });

  it("handles no activity", () => {
    expect(computeStreak([], "2027-01-01")).toMatchObject({ current: 0, longest: 0, activeToday: false });
  });
});

describe("time zones", () => {
  it("gives the date and hour on a clock elsewhere", () => {
    const moment = new Date("2026-12-31T20:00:00Z");
    expect(localTime("Asia/Kolkata", moment)).toEqual({ day: "2027-01-01", hour: 1 });
    expect(localTime("America/Los_Angeles", moment)).toEqual({ day: "2026-12-31", hour: 12 });
  });

  it("rejects unknown zones", () => {
    expect(validZone("Asia/Kolkata")).toBe("Asia/Kolkata");
    expect(validZone("Mars/Base'; drop table words;--")).toBeUndefined();
    expect(validZone(null)).toBeUndefined();
  });
});

describe("activity days", () => {
  let db: Db;
  beforeAll(async () => {
    db = await createEmbeddedDb();
    await db.insert(user).values(["asha", "ben"].map((id) => ({ id, name: id, email: `${id}@example.test` })));
    const [word] = await db.insert(words).values({ userId: "asha", term: "a", termNormalized: "a", meanings: [], createdAt: new Date("2026-12-29T22:00:00Z") }).returning();
    await db.insert(lookupEvents).values({ userId: "asha", wordId: word.id, createdAt: new Date("2026-12-30T10:00:00Z") });
    await db.insert(reviewEvents).values({ userId: "asha", wordId: word.id, mode: "fill-blank", correct: true, createdAt: new Date("2026-12-30T11:00:00Z") });
  });

  it("uses the person's own calendar and merges the sources", async () => {
    expect((await activityDays(db, "asha", "UTC")).sort()).toEqual(["2026-12-29", "2026-12-30"]);
    // 22:00 UTC is already the next morning in India.
    expect((await activityDays(db, "asha", "Asia/Kolkata")).sort()).toEqual(["2026-12-30"]);
  });

  it("never includes another user's days", async () => {
    expect(await activityDays(db, "ben", "UTC")).toEqual([]);
  });
});

describe("looking up selected text", () => {
  it("cleans up a selection", () => {
    expect(cleanSelection("  “Serendipity,” ")).toBe("serendipity");
    expect(cleanSelection("well-known")).toBe("well-known");
    expect(cleanSelection("break   the ice.")).toBe("break the ice");
  });

  it("ignores selections that are not a word or short phrase", () => {
    expect(cleanSelection("")).toBeUndefined();
    expect(cleanSelection("12, 13")).toBeUndefined();
    expect(cleanSelection("one two three four")).toBeUndefined();
    expect(cleanSelection("x".repeat(41))).toBeUndefined();
  });
});
