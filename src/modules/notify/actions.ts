"use server";

import { attempt, UserError } from "@/lib/result";
import { authorize } from "../auth/viewer";
import { removeSubscription, saveSubscription } from "./push";

type BrowserSubscription = { endpoint?: string; keys?: { p256dh?: string; auth?: string } };

/** Saves this device for the signed-in user's alerts. Takes the browser's PushSubscription JSON. */
export async function turnOnAlertsAction(sub: BrowserSubscription) {
  return attempt(async () => {
    const me = await authorize();
    if (!sub.endpoint?.startsWith("https://") || !sub.keys?.p256dh || !sub.keys.auth) {
      throw new UserError("Alerts couldn't be turned on. Try again.");
    }
    await saveSubscription({ userId: me.id }, { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } });
  });
}

export async function turnOffAlertsAction(endpoint: string) {
  return attempt(async () => {
    const me = await authorize();
    await removeSubscription({ userId: me.id }, endpoint);
  });
}
