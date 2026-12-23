"use client";

import { useEffect, useState } from "react";
import { Avatar } from "@/ui/Avatar";
import type { AppData } from "./CrewApp";

type PushState = "loading" | "on" | "off" | "blocked" | "needs-home-screen" | "unsupported";

const isIphone = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isInstalled = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

function keyBytes(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function currentPushState(): Promise<PushState> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return isIphone() && !isInstalled() ? "needs-home-screen" : "unsupported";
  }
  if (Notification.permission === "denied") return "blocked";
  const reg = await navigator.serviceWorker.getRegistration("/crew/");
  const sub = await reg?.pushManager.getSubscription();
  return sub ? "on" : "off";
}

export function SettingsScreen({ data, pending }: { data: AppData; pending: number }) {
  const [push, setPush] = useState<PushState>("loading");
  const [pushError, setPushError] = useState<string | null>(null);

  useEffect(() => {
    currentPushState().then(setPush);
  }, []);

  const turnOn = async () => {
    setPushError(null);
    try {
      if (!data.pushKey) throw new Error("Notifications aren't set up on our end yet. Call the office.");
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setPush(permission === "denied" ? "blocked" : "off");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(data.pushKey) });
      const res = await fetch("/api/crew/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub) });
      if (!res.ok) throw new Error("Couldn't turn them on. Check your signal and try again.");
      setPush("on");
    } catch (err) {
      setPushError(err instanceof Error ? err.message : "Couldn't turn them on. Try again.");
    }
  };

  const turnOff = async () => {
    const reg = await navigator.serviceWorker.getRegistration("/crew/");
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await fetch("/api/crew/push", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub) }).catch(() => {});
      await sub.unsubscribe();
    }
    setPush("off");
  };

  return (
    <div className="px-4" style={{ paddingTop: "max(1.25rem, env(safe-area-inset-top))" }}>
      <h1 className="mb-5 text-3xl font-bold text-ink">Settings</h1>

      <section className="flex items-center gap-4 rounded-3xl bg-surface p-5 shadow-sm">
        <Avatar path={data.me.imagePath} name={data.me.name} size="lg" />
        <div>
          <p className="text-xl font-bold text-ink">{data.me.name}</p>
          <p className="text-base text-muted">Soft Water Pros contractor</p>
        </div>
      </section>

      <section className="mt-4 rounded-3xl bg-surface p-5 shadow-sm">
        <h2 className="text-lg font-bold text-ink">🔔 Notifications</h2>
        <p className="mt-1 text-base text-muted">Get told right away about new jobs and changes.</p>
        <div className="mt-4">
          {push === "loading" && <p className="text-base text-muted">Checking…</p>}
          {push === "on" && (
            <div className="flex items-center justify-between gap-3">
              <p className="text-lg font-semibold text-brand-strong">✓ On</p>
              <button onClick={turnOff} className="text-base font-semibold text-muted underline">
                Turn off
              </button>
            </div>
          )}
          {push === "off" && (
            <button onClick={turnOn} className="w-full rounded-2xl bg-brand-strong py-4 text-lg font-bold text-white">
              Turn on notifications
            </button>
          )}
          {push === "blocked" && (
            <p className="rounded-2xl bg-warning-soft p-4 text-base text-warning">
              Notifications are blocked. Open your phone&apos;s <strong>Settings</strong>, find <strong>Soft Water Pros</strong> (or your browser), and allow notifications.
            </p>
          )}
          {push === "needs-home-screen" && <HomeScreenSteps />}
          {push === "unsupported" && (
            <p className="rounded-2xl bg-warning-soft p-4 text-base text-warning">
              This browser can&apos;t get notifications. On iPhone use Safari, on Android use Chrome, and add the app to your home screen.
            </p>
          )}
          {pushError && <p className="mt-3 rounded-2xl bg-danger-soft p-3 text-base text-danger">{pushError}</p>}
        </div>
      </section>

      <PasswordForm />

      <section className="mt-4 rounded-3xl bg-surface p-5 shadow-sm">
        <button
          onClick={async () => {
            if (pending > 0) {
              alert(`You have ${pending} item${pending === 1 ? "" : "s"} waiting to upload. Get signal and wait for them to send before signing out.`);
              return;
            }
            await fetch("/api/crew/session", { method: "DELETE" }).catch(() => {});
            try {
              localStorage.removeItem("crew:data");
            } catch {}
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload: a fresh sign-in
            window.location.href = "/crew/login";
          }}
          className="w-full rounded-2xl border-2 border-border-strong py-4 text-lg font-semibold text-ink"
        >
          Sign out
        </button>
        <button onClick={() => window.location.reload()} className="mt-3 w-full py-2 text-base font-medium text-muted underline">
          Reload the app
        </button>
      </section>
    </div>
  );
}

function HomeScreenSteps() {
  return (
    <div className="rounded-2xl bg-warning-soft p-4 text-base text-ink">
      <p className="font-bold">First, add this app to your home screen:</p>
      <ol className="mt-2 list-decimal space-y-1 pl-5">
        <li>
          In <strong>Safari</strong>, tap the <strong>Share</strong> button (square with an arrow up).
        </li>
        <li>
          Tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.
        </li>
        <li>
          Open <strong>Soft Water Pros</strong> from your home screen and come back here.
        </li>
      </ol>
    </div>
  );
}

function PasswordForm() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const field = "h-12 w-full rounded-xl border-2 border-border-strong bg-surface px-3 text-base text-ink focus:border-brand-strong focus:outline-none";

  return (
    <form
      className="mt-4 space-y-3 rounded-3xl bg-surface p-5 shadow-sm"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMessage(null);
        try {
          const res = await fetch("/api/crew/password", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ current, next }),
          });
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          if (res.ok) {
            setCurrent("");
            setNext("");
            setMessage({ ok: true, text: "Password changed." });
          } else setMessage({ ok: false, text: body.error ?? "Couldn't change it. Try again." });
        } catch {
          setMessage({ ok: false, text: "No signal. Try again when you have service." });
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2 className="text-lg font-bold text-ink">🔒 Change password</h2>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-muted">Current password</span>
        <input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className={field} required />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-muted">New password (8 or more characters)</span>
        <input type="password" autoComplete="new-password" minLength={8} value={next} onChange={(e) => setNext(e.target.value)} className={field} required />
      </label>
      {message && (
        <p className={`rounded-xl p-3 text-base ${message.ok ? "bg-brand-soft text-brand-strong" : "bg-danger-soft text-danger"}`}>{message.text}</p>
      )}
      <button type="submit" disabled={busy} className="w-full rounded-2xl bg-ink py-4 text-lg font-bold text-white disabled:opacity-50">
        {busy ? "Saving…" : "Change password"}
      </button>
      <p className="text-sm text-muted">Forgot it? Call the office and they&apos;ll reset it.</p>
    </form>
  );
}
