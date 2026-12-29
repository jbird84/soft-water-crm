import "server-only";
import { formatDay } from "@/lib/dates";
import { db, unwrap } from "@/lib/server/db";
import { emailReady, layout, sendEmail, text } from "./email";
import { pushToUsers } from "./push";

/** Where the office opens the CRM. */
const CRM_URL = "https://crm.letsgoh2o.com";

/** How long a lead can sit with nothing new on its timeline before the office is reminded. */
export const ATTENTION_HOURS = 24;

type LeadRow = {
  id: string;
  title: string;
  install_date: string | null;
  stage: { name: string };
  contact: { first_name: string; last_name: string; city: string | null; state: string | null };
};

const LEAD_SELECT =
  "id, title, install_date, stage:pipeline_stages(name), contact:contacts(first_name, last_name, city, state)";

const customer = (r: LeadRow) => [r.contact.first_name, r.contact.last_name].filter(Boolean).join(" ") || "A customer";
const place = (r: LeadRow) => [r.contact.city, r.contact.state].filter(Boolean).join(", ");

type Office = { id: string; name: string; email: string }[];

async function office(): Promise<Office> {
  return unwrap(await db().from("crm_users").select("id, name, email").eq("active", true)) as Office;
}

/**
 * Tells every active CRM user: a push on each device they turned it on for,
 * plus an email. Never throws; what can't go out is logged.
 */
async function tellOffice(message: { title: string; body: string; url: string; lines: string[] }) {
  try {
    const people = await office();
    await pushToUsers(
      people.map((p) => p.id),
      { title: message.title, body: message.body, url: message.url },
    );
    if (!emailReady()) return;
    const url = CRM_URL + message.url;
    await Promise.all(
      people.map((p) =>
        sendEmail({
          to: p.email,
          subject: message.title,
          text: `${message.lines.join("\n")}\n\nOpen the CRM: ${url}`,
          html: layout(message.title, message.lines.map(text), { label: "Open in the CRM", url }),
        }).catch((err) => console.error("Couldn't email", p.email, err)),
      ),
    );
  } catch (err) {
    console.error("Couldn't alert the office", message.title, err);
  }
}

/** A new order came in from the website. */
export async function alertNewLead(leadId: string) {
  const { data } = await db().from("leads").select(LEAD_SELECT).eq("id", leadId).maybeSingle();
  if (!data) return;
  const r = data as unknown as LeadRow;
  const details = [r.title, place(r), r.install_date && `wants ${formatDay(r.install_date)}`].filter(Boolean).join(" · ");
  await tellOffice({
    title: `New lead: ${customer(r)}`,
    body: details,
    url: `/leads/${r.id}`,
    lines: [`${customer(r)} just ordered on the website.`, details, `It's in ${r.stage.name}.`],
  });
}

/** Leads that have sat a day with nothing new. Marks them so each is only raised once a day. */
export async function alertStaleLeads(): Promise<number> {
  const taken = unwrap(await db().rpc("crm_take_stale_leads", { p_hours: ATTENTION_HOURS })) as { lead_id: string }[];
  const ids = taken.map((t) => t.lead_id);
  if (!ids.length) return 0;
  const rows = unwrap(await db().from("leads").select(LEAD_SELECT).in("id", ids)) as unknown as LeadRow[];
  const line = (r: LeadRow) => `${customer(r)}: ${r.title}, in ${r.stage.name}`;

  if (rows.length === 1) {
    const r = rows[0];
    await tellOffice({
      title: `Check on ${customer(r)}`,
      body: `No updates in ${ATTENTION_HOURS} hours. ${r.title}, in ${r.stage.name}.`,
      url: `/leads/${r.id}`,
      lines: [
        `${customer(r)} hasn't had an update in ${ATTENTION_HOURS} hours.`,
        line(r),
        "Reach out or add a note so they know they're taken care of.",
      ],
    });
  } else {
    await tellOffice({
      title: `${rows.length} leads need attention`,
      body: rows.map(customer).join(", "),
      url: "/leads",
      lines: [
        `These leads haven't had an update in ${ATTENTION_HOURS} hours:`,
        ...rows.map(line),
        "Reach out or add a note so they know they're taken care of.",
      ],
    });
  }
  return rows.length;
}
