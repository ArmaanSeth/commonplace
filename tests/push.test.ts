import { createECDH, randomBytes } from "node:crypto";
import * as webpush from "web-push";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { dailyWord } from "@/lib/daily";
import { createEmbeddedDb, type Db } from "@/lib/db/client";
import { allSubscriptions, getSubscription, listSubscriptions, removeSubscription, saveSubscription } from "@/lib/db/push";
import { user } from "@/lib/db/schema";
import { dailyMessage, isDue, isPushEndpoint, send, sendDue, type Sender } from "@/lib/push";

vi.mock("web-push", async (original) => ({ ...(await original<typeof import("web-push")>()), sendNotification: vi.fn() }));

describe("notification timing", () => {
  const sub = { zone: "Asia/Kolkata", hour: 8, lastSentOn: null as string | null };

  it("is due once the chosen hour has come on the person's own clock", () => {
    // 07:29 in India, then 08:00.
    expect(isDue(sub, new Date("2027-01-01T01:59:00Z"))).toBe(false);
    expect(isDue(sub, new Date("2027-01-01T02:30:00Z"))).toBe(true);
  });

  it("goes out once a day, and catches up if an earlier run was missed", () => {
    const later = new Date("2027-01-01T09:00:00Z");
    expect(isDue({ ...sub, lastSentOn: "2027-01-01" }, later)).toBe(false);
    expect(isDue({ ...sub, lastSentOn: "2026-12-31" }, later)).toBe(true);
  });

  it("sends the word for the person's date, not the server's", () => {
    const moment = new Date("2026-12-31T20:00:00Z");
    const india = dailyMessage("Asia/Kolkata", moment);
    expect(india.day).toBe("2027-01-01");
    expect(india.title).toBe(`Word of the day: ${dailyWord(new Date(2027, 0, 1)).term}`);
    expect(dailyMessage("America/Los_Angeles", moment).title).toBe(`Word of the day: ${dailyWord(new Date(2026, 11, 31)).term}`);
  });
});

describe("push addresses", () => {
  it("accepts the big browsers' services and nothing else", () => {
    expect(isPushEndpoint("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(isPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/abc")).toBe(true);
    expect(isPushEndpoint("https://web.push.apple.com/abc")).toBe(true);
    expect(isPushEndpoint("https://wns2-par02p.notify.windows.com/?token=x")).toBe(true);
    expect(isPushEndpoint("http://fcm.googleapis.com/x")).toBe(false);
    expect(isPushEndpoint("https://fcm.googleapis.com.evil.test/x")).toBe(false);
    expect(isPushEndpoint("https://127.0.0.1/x")).toBe(false);
    expect(isPushEndpoint("https://fcm.googleapis.com:8443/x")).toBe(false);
    expect(isPushEndpoint("not a url")).toBe(false);
  });
});

describe("stored devices and the scheduled run", () => {
  let db: Db;
  const device = (n: number, extra = {}) => ({
    endpoint: `https://fcm.googleapis.com/fcm/send/${n}`,
    p256dh: "p",
    auth: "a",
    zone: "UTC",
    hour: 8,
    ...extra,
  });

  beforeAll(async () => {
    db = await createEmbeddedDb();
    await db.insert(user).values(["asha", "ben"].map((id) => ({ id, name: id, email: `${id}@example.test` })));
    await saveSubscription(db, "asha", device(1));
    await saveSubscription(db, "asha", device(2, { hour: 20 }));
    await saveSubscription(db, "ben", device(3, { zone: "Asia/Kolkata" }));
  });

  it("keeps devices with their owner", async () => {
    expect(await listSubscriptions(db, "asha")).toHaveLength(2);
    expect(await getSubscription(db, "ben", device(1).endpoint)).toBeUndefined();
    await removeSubscription(db, "ben", device(1).endpoint);
    expect(await listSubscriptions(db, "asha")).toHaveLength(2);
  });

  it("moves a device to whoever signs in on it, and updates rather than duplicates", async () => {
    await saveSubscription(db, "ben", device(4, { hour: 6 }));
    await saveSubscription(db, "asha", device(4, { hour: 7 }));
    const rows = (await allSubscriptions(db)).filter((row) => row.endpoint === device(4).endpoint);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ userId: "asha", hour: 7 });
    await removeSubscription(db, "asha", device(4).endpoint);
  });

  it("sends to those who are due, once, and forgets devices that are gone", async () => {
    const calls: string[] = [];
    const outcome: Record<string, "sent" | "gone" | "failed"> = {
      [device(1).endpoint]: "sent",
      [device(3).endpoint]: "gone",
    };
    const sender: Sender = async (subscription) => {
      calls.push(subscription.endpoint);
      return outcome[subscription.endpoint] ?? "failed";
    };
    // 09:00 UTC: device 1 is due (8am), device 2 is not (8pm), device 3 is in India (14:30, due).
    const now = new Date("2027-01-01T09:00:00Z");
    expect(await sendDue(db, now, sender)).toEqual({ due: 2, sent: 1, removed: 1, failed: 0 });
    expect(calls.sort()).toEqual([device(1).endpoint, device(3).endpoint]);

    calls.length = 0;
    expect(await sendDue(db, now, sender)).toEqual({ due: 0, sent: 0, removed: 0, failed: 0 });
    expect(calls).toEqual([]);
    expect((await allSubscriptions(db)).map((row) => row.endpoint).sort()).toEqual([device(1).endpoint, device(2).endpoint]);
  });
});

describe("sending", () => {
  const keys = webpush.generateVAPIDKeys();
  // A device's own key pair, as its browser would make.
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  const device = {
    id: "x",
    userId: "u",
    endpoint: "https://fcm.googleapis.com/fcm/send/abc",
    p256dh: ecdh.getPublicKey("base64url"),
    auth: randomBytes(16).toString("base64url"),
    zone: "UTC",
    hour: 8,
    lastSentOn: null,
    createdAt: new Date(),
  };

  afterEach(() => vi.mocked(webpush.sendNotification).mockReset());

  it("builds a signed, encrypted request the push service accepts", () => {
    const details = webpush.generateRequestDetails(
      { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
      JSON.stringify(dailyMessage("UTC")),
      { vapidDetails: { subject: "https://example.com", publicKey: keys.publicKey, privateKey: keys.privateKey }, TTL: 43_200 },
    );
    expect(details.headers["Content-Encoding"]).toBe("aes128gcm");
    expect(details.headers.Authorization).toMatch(/^vapid t=/);
    expect(Number(details.headers.TTL)).toBe(43_200);
    expect((details.body as Buffer).toString("utf8")).not.toContain("Word of the day");
  });

  it("tells a finished device from a passing failure", async () => {
    process.env.VAPID_PUBLIC_KEY = keys.publicKey;
    process.env.VAPID_PRIVATE_KEY = keys.privateKey;
    const push = vi.mocked(webpush.sendNotification);
    const message = { title: "t", body: "b", url: "/today" };
    push.mockResolvedValueOnce({ statusCode: 201, body: "", headers: {} });
    expect(await send(device, message)).toBe("sent");
    push.mockRejectedValueOnce(Object.assign(new Error("gone"), { statusCode: 410 }));
    expect(await send(device, message)).toBe("gone");
    vi.spyOn(console, "error").mockImplementation(() => {});
    push.mockRejectedValueOnce(Object.assign(new Error("busy"), { statusCode: 503 }));
    expect(await send(device, message)).toBe("failed");
  });
});
