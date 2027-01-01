import { sendNotification } from "web-push";
import { partLabel } from "@/components/Senses";
import { dailyWordOn } from "./daily";
import type { Db } from "./db/client";
import { allSubscriptions, markSent, removeById, type PushSubscriptionRow } from "./db/push";
import { localTime, validZone } from "./streak";

export type Message = { title: string; body: string; url: string };
export type Sender = (subscription: PushSubscriptionRow, message: Message) => Promise<"sent" | "gone" | "failed">;

export const pushConfigured = () => Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

// The address is chosen by the person's browser, and the server posts to it.
// Only the push services of the major browsers are accepted.
const SERVICES = [/^fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/];

export function isPushEndpoint(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.port && SERVICES.some((service) => service.test(url.hostname));
  } catch {
    return false;
  }
}

/** The word of the day as a notification, for the calendar day on the given clock. */
export function dailyMessage(zone: string, now = new Date()): Message & { day: string } {
  const { day } = localTime(zone, now);
  const [year, month, date] = day.split("-").map(Number);
  const { term, meaning } = dailyWordOn(year, month, date);
  return {
    day,
    title: `Word of the day: ${term}`,
    body: `${partLabel(meaning.partOfSpeech)} ${meaning.definition}`,
    url: "/today",
  };
}

/** A device is due once its chosen hour has come round on its own clock, and not again that day. */
export function isDue(subscription: Pick<PushSubscriptionRow, "zone" | "hour" | "lastSentOn">, now = new Date()) {
  const { day, hour } = localTime(validZone(subscription.zone) ?? "UTC", now);
  return subscription.lastSentOn !== day && hour >= subscription.hour;
}

export const send: Sender = async (subscription, message) => {
  try {
    await sendNotification(
      { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
      JSON.stringify(message),
      {
        vapidDetails: {
          subject: process.env.VAPID_SUBJECT ?? process.env.BETTER_AUTH_URL ?? "https://example.com",
          publicKey: process.env.VAPID_PUBLIC_KEY!,
          privateKey: process.env.VAPID_PRIVATE_KEY!,
        },
        // A word that arrives after the day is over is no use.
        TTL: 12 * 3600,
      },
    );
    return "sent";
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    // The device has unsubscribed or uninstalled the app.
    if (status === 404 || status === 410) return "gone";
    console.error("Push failed", status ?? error);
    return "failed";
  }
};

/** Sends today's word to every device whose time has come. Called on a schedule. */
export async function sendDue(db: Db, now = new Date(), sender: Sender = send) {
  const due = (await allSubscriptions(db)).filter((subscription) => isDue(subscription, now));
  const result = { due: due.length, sent: 0, removed: 0, failed: 0 };

  for (let i = 0; i < due.length; i += 10) {
    await Promise.all(
      due.slice(i, i + 10).map(async (subscription) => {
        const { day, ...message } = dailyMessage(validZone(subscription.zone) ?? "UTC", now);
        const outcome = await sender(subscription, message);
        if (outcome === "sent") {
          await markSent(db, subscription.id, day);
          result.sent++;
        } else if (outcome === "gone") {
          await removeById(db, subscription.id);
          result.removed++;
        } else {
          result.failed++;
        }
      }),
    );
  }
  return result;
}
