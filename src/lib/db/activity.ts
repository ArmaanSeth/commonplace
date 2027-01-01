import { eq, sql } from "drizzle-orm";
import type { Day } from "../streak";
import type { Db } from "./client";
import { lookupEvents, reviewEvents, words } from "./schema";

/**
 * The days (by the given time zone's calendar) on which the user answered a quiz question,
 * opened a word from search, or saved a word. Most recent 800 days.
 */
export async function activityDays(db: Db, userId: string, zone: string): Promise<Day[]> {
  const sources = [
    { table: reviewEvents, at: reviewEvents.createdAt, owner: reviewEvents.userId },
    { table: lookupEvents, at: lookupEvents.createdAt, owner: lookupEvents.userId },
    { table: words, at: words.createdAt, owner: words.userId },
  ];
  const lists = await Promise.all(
    sources.map(({ table, at, owner }) => {
      const day = sql<string>`to_char((${at} at time zone ${zone})::date, 'YYYY-MM-DD')`;
      // Ordered by the first column: the time zone is a parameter, so the expression cannot be repeated.
      return db.selectDistinct({ day }).from(table).where(eq(owner, userId)).orderBy(sql`1 desc`).limit(800);
    }),
  );
  return [...new Set(lists.flat().map((row) => row.day))];
}
