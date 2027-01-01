"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import type { Streak as StreakData } from "@/lib/streak";

const weekday = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long" });

/** Days in a row with something learned, and the last seven days at a glance. */
export function Streak({ refreshKey = 0 }: { refreshKey?: number }) {
  const [streak, setStreak] = useState<StreakData>();

  useEffect(() => {
    // Only the browser knows which calendar the person lives by.
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    api<StreakData>(`/api/streak?tz=${encodeURIComponent(zone)}`).then(setStreak, () => {});
  }, [refreshKey]);

  if (!streak) return <div className="sheet h-[7.25rem]" aria-hidden />;

  const { current, longest, activeToday, week } = streak;
  const note = activeToday
    ? "You've practised today."
    : current > 0
      ? "Look up a word or answer a quiz question today to keep it going."
      : "Look up a word or answer a quiz question to start a streak.";

  return (
    <section aria-label="Streak" className="sheet space-y-3 px-5 py-4 sm:px-7">
      <div className="flex items-center justify-between gap-4">
        <p className="flex items-baseline gap-2">
          <span className="font-serif text-5xl leading-none text-plum">{current}</span>
          <span className="text-muted">{current === 1 ? "day" : "days"} in a row</span>
        </p>
        <ol className="flex gap-1.5">
          {week.map(({ day, active }, index) => (
            <li key={day} className="flex flex-col items-center gap-1">
              <span
                className={`size-6 rounded-full border-2 ${active ? "border-plum bg-plum" : index === week.length - 1 ? "border-plum" : "border-line"}`}
                role="img"
                aria-label={`${weekday(day)}: ${active ? "practised" : "not yet"}`}
              />
              <span className="text-[0.7rem] text-faint" aria-hidden>
                {weekday(day).charAt(0)}
              </span>
            </li>
          ))}
        </ol>
      </div>
      <p className="text-sm text-muted">
        {note}
        {longest > current && longest > 1 && <> Your best is {longest} days.</>}
      </p>
    </section>
  );
}
