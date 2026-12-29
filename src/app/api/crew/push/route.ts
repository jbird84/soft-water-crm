/** POST /api/crew/push saves this phone for notifications; DELETE forgets it. Body: the browser's PushSubscription JSON. */
import { UserError } from "@/lib/result";
import { removeSubscription, saveSubscription } from "@/modules/notify/push";
import { crewRoute } from "../respond";

type Body = { endpoint?: string; keys?: { p256dh?: string; auth?: string } };

async function read(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Body;
  if (!body.endpoint?.startsWith("https://")) throw new UserError("Notifications couldn't be turned on.");
  return body;
}

export async function POST(req: Request) {
  return crewRoute(async (me) => {
    const body = await read(req);
    if (!body.keys?.p256dh || !body.keys.auth) throw new UserError("Notifications couldn't be turned on.");
    await saveSubscription({ contractorId: me.id }, { endpoint: body.endpoint!, keys: { p256dh: body.keys.p256dh, auth: body.keys.auth } });
  });
}

export async function DELETE(req: Request) {
  return crewRoute(async (me) => {
    await removeSubscription({ contractorId: me.id }, (await read(req)).endpoint!);
  });
}
