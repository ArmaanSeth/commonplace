"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/client";

const hours = Array.from({ length: 24 }, (_, hour) => hour);
const label = (hour: number) => `${hour % 12 || 12}:00 ${hour < 12 ? "am" : "pm"}`;
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

// The browser wants the public key as bytes.
function keyBytes(base64: string) {
  const padded = base64.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(base64.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

type Status = "checking" | "unsupported" | "blocked" | "off" | "on";

/** Turns the daily word notification on or off for this device. */
export function DailyNotifications({ publicKey }: { publicKey?: string }) {
  const [status, setStatus] = useState<Status>("checking");
  const [hour, setHour] = useState(8);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function register() {
    return navigator.serviceWorker.register("/sw.js").then(() => navigator.serviceWorker.ready);
  }

  const body = (subscription: PushSubscription, chosen: number) => ({ ...subscription.toJSON(), zone: zone(), hour: chosen });

  useEffect(() => {
    if (!publicKey) return;
    if (!("serviceWorker" in navigator && "PushManager" in window && "Notification" in window)) return setStatus("unsupported");
    (async () => {
      const registration = await register();
      const subscription = await registration.pushManager.getSubscription();
      if (!subscription) return setStatus(Notification.permission === "denied" ? "blocked" : "off");
      setStatus("on");
      try {
        const saved = await api<{ hour: number; zone: string }>(`/api/push/subscribe?endpoint=${encodeURIComponent(subscription.endpoint)}`);
        setHour(saved.hour);
        // After travelling, the word should follow the local clock.
        if (saved.zone !== zone()) await api("/api/push/subscribe", "POST", body(subscription, saved.hour));
      } catch {
        // The server forgot this device: register it again.
        await api("/api/push/subscribe", "POST", body(subscription, 8)).catch(() => {});
      }
    })().catch(() => setStatus("unsupported"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publicKey]);

  async function turnOn() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      // This must follow a tap, or the browser refuses to ask.
      if ((await Notification.requestPermission()) !== "granted") {
        setStatus("blocked");
        return;
      }
      const registration = await register();
      const options = { userVisibleOnly: true, applicationServerKey: keyBytes(publicKey!) };
      const subscription = await registration.pushManager.subscribe(options).catch(async () => {
        // A subscription made with other keys is in the way.
        await (await registration.pushManager.getSubscription())?.unsubscribe();
        return registration.pushManager.subscribe(options);
      });
      await api("/api/push/subscribe", "POST", body(subscription, hour));
      setStatus("on");
      setMessage("On. You'll get the word around that time each day.");
    } catch (caught) {
      setError(caught instanceof Error && caught.message ? caught.message : "Couldn't turn notifications on. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const subscription = await (await register()).pushManager.getSubscription();
      if (subscription) {
        await api("/api/push/subscribe", "DELETE", { endpoint: subscription.endpoint });
        await subscription.unsubscribe();
      }
      setStatus("off");
    } catch (caught) {
      setError((caught as Error).message);
    }
    setBusy(false);
  }

  async function changeHour(chosen: number) {
    setHour(chosen);
    setError("");
    setMessage("");
    try {
      const subscription = await (await register()).pushManager.getSubscription();
      if (subscription) await api("/api/push/subscribe", "POST", body(subscription, chosen));
      setMessage(`You'll get the word around ${label(chosen)} your time.`);
    } catch (caught) {
      setError((caught as Error).message);
    }
  }

  async function test() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api("/api/push/test", "POST");
      setMessage("Sent. It should arrive in a few seconds.");
    } catch (caught) {
      setError((caught as Error).message);
    }
    setBusy(false);
  }

  const ios = typeof navigator !== "undefined" && /iphone|ipad/i.test(navigator.userAgent);

  return (
    <section className="space-y-3 p-5 sm:p-7">
      <h2 className="font-serif text-2xl">Daily word</h2>
      {!publicKey ? (
        <p className="text-[0.95rem] text-muted">Notifications aren't set up on this server yet.</p>
      ) : status === "checking" ? (
        <p className="text-[0.95rem] text-muted">Checking this device…</p>
      ) : status === "unsupported" ? (
        <p className="text-[0.95rem] text-muted">
          {ios
            ? "On an iPhone, add Commonplace to your Home Screen and open it from there to turn notifications on."
            : "This browser can't show notifications. On Android, use Chrome or Samsung Internet."}
        </p>
      ) : status === "blocked" ? (
        <p className="text-[0.95rem] text-muted">Notifications are blocked for this site. Allow them in your browser's site settings, then reload.</p>
      ) : (
        <>
          <p className="text-[0.95rem] text-muted">Get the word of the day as a notification on this device.</p>
          <label className="flex items-center justify-between gap-3">
            <span>Send it around</span>
            <select id="notify-hour" className="field w-auto! py-2!" value={hour} onChange={(event) => changeHour(Number(event.target.value))} disabled={busy}>
              {hours.map((value) => (
                <option key={value} value={value}>{label(value)}</option>
              ))}
            </select>
          </label>
          {status === "off" ? (
            <button className="btn w-full" onClick={turnOn} disabled={busy}>Turn on notifications</button>
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row">
              <button className="btn-soft flex-1" onClick={test} disabled={busy}>Send one now</button>
              <button className="btn-soft flex-1" onClick={turnOff} disabled={busy}>Turn off</button>
            </div>
          )}
        </>
      )}
      {message && <p role="status" className="text-good">{message}</p>}
      {error && <p role="alert" className="text-bad">{error}</p>}
    </section>
  );
}
