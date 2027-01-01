import { and, eq } from "drizzle-orm";
import type { Db } from "./client";
import { pushSubscriptions } from "./schema";

export type PushSubscriptionRow = typeof pushSubscriptions.$inferSelect;

export type SubscriptionInput = { endpoint: string; p256dh: string; auth: string; zone: string; hour: number };

/** Saves a device. Signing in as someone else on the same device moves it to them. */
export async function saveSubscription(db: Db, userId: string, input: SubscriptionInput) {
  await db
    .insert(pushSubscriptions)
    .values({ userId, ...input })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: { userId, p256dh: input.p256dh, auth: input.auth, zone: input.zone, hour: input.hour },
    });
}

export async function getSubscription(db: Db, userId: string, endpoint: string) {
  const [row] = await db
    .select()
    .from(pushSubscriptions)
    .where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, endpoint)));
  return row;
}

export const removeSubscription = async (db: Db, userId: string, endpoint: string) => {
  await db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, endpoint)));
};

export const listSubscriptions = (db: Db, userId: string) =>
  db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));

/** Every device, for the scheduled run that sends to all users. */
export const allSubscriptions = (db: Db) => db.select().from(pushSubscriptions);

export const markSent = async (db: Db, id: string, day: string) => {
  await db.update(pushSubscriptions).set({ lastSentOn: day }).where(eq(pushSubscriptions.id, id));
};

export const removeById = async (db: Db, id: string) => {
  await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, id));
};
