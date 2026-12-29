"use client";

import { useEffect, useState } from "react";
import { isInstalled, isIphone, keyBytes, pushSupported } from "@/lib/push-client";
import { turnOffAlertsAction, turnOnAlertsAction } from "@/modules/notify/actions";
import { Button } from "@/ui/Button";
import { FormError } from "@/ui/Field";

type State = "loading" | "on" | "off" | "blocked" | "needs-home-screen" | "unsupported";

const WORKER = "/crm-sw.js";

async function currentState(): Promise<State> {
  if (!pushSupported()) return isIphone() && !isInstalled() ? "needs-home-screen" : "unsupported";
  if (Notification.permission === "denied") return "blocked";
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  return sub ? "on" : "off";
}

/** Push alerts for new leads and leads that need attention, on this phone or computer. */
export function AlertsSwitch({ pushKey }: { pushKey: string | null }) {
  const [state, setState] = useState<State>("loading");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    currentState().then(setState);
  }, []);

  const turnOn = async () => {
    setError(null);
    setBusy(true);
    try {
      if (!pushKey) throw new Error("Push alerts aren't set up on the server yet.");
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "blocked" : "off");
        return;
      }
      await navigator.serviceWorker.register(WORKER, { scope: "/" });
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(pushKey) });
      const result = await turnOnAlertsAction(sub.toJSON());
      if (!result.ok) {
        await sub.unsubscribe();
        throw new Error(result.error);
      }
      setState("on");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't turn them on. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    setBusy(true);
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await turnOffAlertsAction(sub.endpoint).catch(() => {});
      await sub.unsubscribe();
    }
    setState("off");
    setBusy(false);
  };

  return (
    <div className="grid gap-3 text-sm">
      <p className="text-muted">
        Get a notification when a website order comes in, and when a lead goes 24 hours without an update (checked
        hourly, 8am to 8pm). Email alerts always go to your sign-in email. Turn push on separately on each phone and
        computer you use.
      </p>
      {state === "loading" && <p className="text-muted">Checking…</p>}
      {state === "on" && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="font-medium text-brand-strong">On for this device.</p>
          <Button size="sm" variant="secondary" onClick={turnOff} disabled={busy}>
            Turn off
          </Button>
        </div>
      )}
      {state === "off" && (
        <div>
          <Button onClick={turnOn} disabled={busy}>
            Turn on alerts for this device
          </Button>
        </div>
      )}
      {state === "blocked" && (
        <p>
          Notifications are blocked for the CRM. Allow them in your phone&apos;s or browser&apos;s settings, then come back
          here.
        </p>
      )}
      {state === "needs-home-screen" && (
        <p>
          On iPhone, alerts only work from the home-screen app. In Safari, tap <strong>Share</strong>, then{" "}
          <strong>Add to Home Screen</strong>, open the CRM from that icon and come back here.
        </p>
      )}
      {state === "unsupported" && <p>This browser can&apos;t show alerts. Try Chrome or Safari.</p>}
      <FormError message={error} />
    </div>
  );
}
