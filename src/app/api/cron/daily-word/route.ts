import { timingSafeEqual } from "node:crypto";
import { fail } from "@/lib/api";
import { getDb } from "@/lib/db/client";
import { pushConfigured, sendDue } from "@/lib/push";

const matches = (given: string, secret: string) => {
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
};

/** Run every hour by a scheduler. Sends each device its word once its chosen hour has come. */
async function run(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !pushConfigured()) return fail("Not set up", 503);
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!matches(given, secret)) return fail("Not allowed", 401);
  return Response.json(await sendDue(await getDb()), { headers: { "cache-control": "no-store" } });
}

export { run as GET, run as POST };
