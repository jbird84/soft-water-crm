/** GET /api/crew/data: the signed-in contractor's jobs and finished-job history. */
import { getCrewData } from "@/modules/crew/service";
import { pushPublicKey } from "@/modules/notify/push";
import { crewRoute } from "../respond";

export async function GET() {
  return crewRoute(async (me) => ({ ...(await getCrewData(me)), pushKey: pushPublicKey() }));
}
