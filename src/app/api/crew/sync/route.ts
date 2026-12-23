/**
 * POST /api/crew/sync: one thing the contractor did, from the phone's outbox
 * (multipart form). Fields: id (from the phone), type (arrived | photo |
 * note | end), leadId, at (when it happened), plus kind + photo for a photo
 * and body for a note. Safe to send more than once.
 */
import { UserError } from "@/lib/result";
import { endJob, markArrived, saveNote, savePhoto } from "@/modules/crew/service";
import { crewRoute } from "../respond";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  return crewRoute(async (me) => {
    const form = await req.formData();
    const get = (key: string) => String(form.get(key) ?? "");
    const id = get("id");
    const leadId = get("leadId");
    const at = get("at");
    if (!UUID.test(id) || !UUID.test(leadId)) throw new UserError("That didn't come through right.");

    switch (get("type")) {
      case "arrived":
        return markArrived(me, leadId, at);
      case "photo": {
        const kind = get("kind");
        const file = form.get("photo");
        if ((kind !== "start" && kind !== "end") || !(file instanceof File)) throw new UserError("That photo didn't come through. Take it again.");
        return savePhoto(me, { id, leadId, kind, at, file });
      }
      case "note":
        return saveNote(me, { id, leadId, at, body: get("body") });
      case "end":
        return endJob(me, leadId, at);
      default:
        throw new UserError("That didn't come through right.");
    }
  });
}
