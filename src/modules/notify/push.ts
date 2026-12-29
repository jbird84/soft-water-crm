import "server-only";
import webpush from "web-push";
import { db, unwrap } from "@/lib/server/db";
import { optionalEnv } from "@/lib/server/env";

export type PushMessage = { title: string; body: string; url?: string };

/** The public half of the push keys, which the app needs to subscribe. */
export const pushPublicKey = () => optionalEnv("VAPID_PUBLIC_KEY") ?? null;

let configured = false;
function ready(): boolean {
  const publicKey = optionalEnv("VAPID_PUBLIC_KEY");
  const privateKey = optionalEnv("VAPID_PRIVATE_KEY");
  if (!publicKey || !privateKey) return false;
  if (!configured) {
    webpush.setVapidDetails("mailto:support@letsgoh2o.com", publicKey, privateKey);
    configured = true;
  }
  return true;
}

type Sub = { endpoint: string; keys: { p256dh: string; auth: string } };

/** Whose phone or computer it is: a contractor's, or a CRM user's. */
export type PushOwner = { contractorId: string } | { userId: string };

const ownerColumn = (owner: PushOwner) =>
  "contractorId" in owner ? { contractor_id: owner.contractorId } : { user_id: owner.userId };

export async function saveSubscription(owner: PushOwner, sub: Sub) {
  unwrap(
    await db()
      .from("push_subscriptions")
      .upsert(
        { contractor_id: null, user_id: null, ...ownerColumn(owner), endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
        { onConflict: "endpoint" },
      ),
  );
}

export async function removeSubscription(owner: PushOwner, endpoint: string) {
  const [column, id] = Object.entries(ownerColumn(owner))[0];
  unwrap(await db().from("push_subscriptions").delete().eq(column, id).eq("endpoint", endpoint));
}

/** Sends to every phone the contractor turned notifications on for. Returns how many got it. */
export async function pushToContractor(contractorId: string, message: PushMessage): Promise<number> {
  return pushTo("contractor_id", [contractorId], message);
}

/** Sends to every phone and computer these CRM users turned notifications on for. */
export async function pushToUsers(userIds: string[], message: PushMessage): Promise<number> {
  return userIds.length ? pushTo("user_id", userIds, message) : 0;
}

async function pushTo(column: "contractor_id" | "user_id", ids: string[], message: PushMessage): Promise<number> {
  if (!ready()) return 0;
  const subs = unwrap(
    await db().from("push_subscriptions").select("endpoint, p256dh, auth").in(column, ids),
  ) as { endpoint: string; p256dh: string; auth: string }[];

  const payload = JSON.stringify({ ...message, url: message.url ?? "/" });
  const results = await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 24 });
        return true;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        // The phone turned them off or the app was removed: forget it.
        if (status === 404 || status === 410) await db().from("push_subscriptions").delete().eq("endpoint", s.endpoint);
        else console.error("Push failed", status, err);
        return false;
      }
    }),
  );
  return results.filter(Boolean).length;
}
