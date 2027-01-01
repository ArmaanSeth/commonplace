import { fail, withUser } from "@/lib/api";
import { listSubscriptions, removeById } from "@/lib/db/push";
import { dailyMessage, pushConfigured, send } from "@/lib/push";

/** Sends today's word to the signed-in person's devices right now. */
export const POST = () =>
  withUser(async (db, userId) => {
    if (!pushConfigured()) return fail("Notifications aren't set up on this server yet.", 503);
    const subscriptions = await listSubscriptions(db, userId);
    if (!subscriptions.length) return fail("Turn notifications on first.", 404);
    let sent = 0;
    for (const subscription of subscriptions) {
      const { day: _day, ...message } = dailyMessage(subscription.zone);
      const outcome = await send(subscription, message);
      if (outcome === "sent") sent++;
      if (outcome === "gone") await removeById(db, subscription.id);
    }
    return sent ? Response.json({ sent }) : fail("The notification couldn't be delivered. Turn it off and on again.", 502);
  });
