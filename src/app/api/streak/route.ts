import { fail, withUser } from "@/lib/api";
import { activityDays } from "@/lib/db/activity";
import { computeStreak, localTime, validZone } from "@/lib/streak";

export const GET = (request: Request) =>
  withUser(async (db, userId) => {
    const zone = validZone(new URL(request.url).searchParams.get("tz"));
    if (!zone) return fail("Unknown time zone", 400);
    const streak = computeStreak(await activityDays(db, userId, zone), localTime(zone).day);
    return Response.json(streak, { headers: { "cache-control": "no-store" } });
  });
