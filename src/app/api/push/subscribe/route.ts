import { z } from "zod";
import { fail, withUser } from "@/lib/api";
import { getSubscription, removeSubscription, saveSubscription } from "@/lib/db/push";
import { isPushEndpoint, pushConfigured } from "@/lib/push";
import { validZone } from "@/lib/streak";

const subscribeInput = z.object({
  endpoint: z.string().max(1000).refine(isPushEndpoint, "This browser's notification service isn't supported"),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
  zone: z.string().refine((zone) => validZone(zone), "Unknown time zone"),
  hour: z.number().int().min(0).max(23),
});

const notReady = () => fail("Notifications aren't set up on this server yet.", 503);

/** What the server has stored for this device, so the screen shows the real hour. */
export const GET = (request: Request) =>
  withUser(async (db, userId) => {
    const endpoint = new URL(request.url).searchParams.get("endpoint") ?? "";
    const row = endpoint ? await getSubscription(db, userId, endpoint) : undefined;
    return row ? Response.json({ hour: row.hour, zone: row.zone }) : fail("Not subscribed", 404);
  });

export const POST = (request: Request) =>
  withUser(async (db, userId) => {
    if (!pushConfigured()) return notReady();
    const { endpoint, keys, zone, hour } = subscribeInput.parse(await request.json());
    await saveSubscription(db, userId, { endpoint, p256dh: keys.p256dh, auth: keys.auth, zone, hour });
    return Response.json({ ok: true });
  });

export const DELETE = (request: Request) =>
  withUser(async (db, userId) => {
    const { endpoint } = z.object({ endpoint: z.string().max(1000) }).parse(await request.json());
    await removeSubscription(db, userId, endpoint);
    return Response.json({ ok: true });
  });
