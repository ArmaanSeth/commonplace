/** A calendar date as YYYY-MM-DD, counted by the person's own clock. */
export type Day = string;

const DAY = 86_400_000;
const index = (day: Day) => Math.round(Date.parse(`${day}T00:00:00Z`) / DAY);
const fromIndex = (n: number): Day => new Date(n * DAY).toISOString().slice(0, 10);

export type Streak = {
  /** Days in a row, ending today, or yesterday while today is still open. */
  current: number;
  longest: number;
  activeToday: boolean;
  /** The last seven days, oldest first. */
  week: { day: Day; active: boolean }[];
};

/** Counts streaks from the days on which something was done. */
export function computeStreak(days: Day[], today: Day): Streak {
  const done = new Set(days.map(index));
  const now = index(today);

  let current = 0;
  for (let n = done.has(now) ? now : now - 1; done.has(n); n--) current++;

  const sorted = [...done].sort((a, b) => a - b);
  let longest = 0;
  let run = 0;
  sorted.forEach((n, i) => {
    run = i > 0 && sorted[i - 1] === n - 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
  });

  return {
    current,
    longest,
    activeToday: done.has(now),
    week: Array.from({ length: 7 }, (_, i) => ({ day: fromIndex(now - 6 + i), active: done.has(now - 6 + i) })),
  };
}

/** A time zone name the runtime accepts, or undefined. */
export function validZone(zone: string | null | undefined) {
  if (!zone || zone.length > 64) return undefined;
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return zone;
  } catch {
    return undefined;
  }
}

/** The date and hour (0 to 23) on a clock in the given time zone. */
export function localTime(zone: string, now = new Date()): { day: Day; hour: number } {
  const part = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
    })
      .formatToParts(now)
      .map(({ type, value }) => [type, value]),
  );
  return { day: `${part.year}-${part.month}-${part.day}`, hour: Number(part.hour) };
}
