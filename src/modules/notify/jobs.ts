import "server-only";
import { formatDay } from "@/lib/dates";
import { formatWindow, JOB_TYPES, type JobType } from "@/lib/jobs";
import { db } from "@/lib/server/db";
import { optionalEnv } from "@/lib/server/env";
import { emailReady, escape, html, layout, sendEmail, text } from "./email";
import { pushToContractor } from "./push";

/** Where contractors open the app. */
export function crewUrl(): string {
  return (optionalEnv("CREW_URL") ?? "https://crm.letsgoh2o.com/crew").replace(/\/$/, "");
}

/** What a contractor is told about a job: no money, ever. */
export type JobSnapshot = {
  leadId: string;
  customerName: string;
  city: string | null;
  installDate: string | null;
  installTime: string | null;
  job: string;
};

type SnapshotRow = {
  id: string;
  title: string;
  job_type: JobType | null;
  install_date: string | null;
  install_time: string | null;
  contact: { first_name: string; last_name: string; city: string | null };
};

export async function jobSnapshot(leadId: string): Promise<JobSnapshot | null> {
  const { data } = await db()
    .from("leads")
    .select("id, title, job_type, install_date, install_time, contact:contacts(first_name, last_name, city)")
    .eq("id", leadId)
    .maybeSingle();
  if (!data) return null;
  const r = data as unknown as SnapshotRow;
  return {
    leadId: r.id,
    customerName: [r.contact.first_name, r.contact.last_name].filter(Boolean).join(" ") || "A customer",
    city: r.contact.city,
    installDate: r.install_date,
    installTime: r.install_time,
    job: r.job_type ? JOB_TYPES[r.job_type].label : r.title,
  };
}

const when = (j: JobSnapshot) =>
  [j.installDate && formatDay(j.installDate), formatWindow(j.installTime)].filter(Boolean).join(", ") || "Date to be set";

export type JobChange = "new" | "rescheduled" | "removed";

/**
 * Tells a contractor about a change to their jobs: a push notification on
 * every phone they turned them on for, plus an email. Never throws; a
 * notification that can't go out is logged and the CRM carries on.
 */
export async function notifyContractor(contractorId: string, job: JobSnapshot, change: JobChange, reason?: string) {
  try {
    const { data: contractor } = await db().from("contractors").select("name, email, active").eq("id", contractorId).maybeSingle();
    if (!contractor?.active) return;

    const place = job.city ? ` · ${job.city}` : "";
    const message = {
      new: { title: `New job: ${job.customerName}`, body: `${when(job)} · ${job.job}${place}` },
      rescheduled: { title: `Job moved: ${job.customerName}`, body: `Now ${when(job)} · ${job.job}${reason ? `. ${reason}` : ""}` },
      removed: { title: `Job taken off your list: ${job.customerName}`, body: `${when(job)} · ${job.job}. Call the office with any questions.` },
    }[change];

    const path = change === "removed" ? "" : `?job=${job.leadId}`;
    const url = crewUrl() + path;
    await pushToContractor(contractorId, { ...message, url: `/crew${path}` });

    if (contractor.email && emailReady()) {
      const first = contractor.name.split(" ")[0];
      await sendEmail({
        to: contractor.email,
        subject: message.title,
        text: `Hi ${first},\n\n${message.title}\n${message.body}\n\nOpen the app: ${url}`,
        html: layout(message.title, [text(`Hi ${first},`), html(`<strong>${escape(message.body)}</strong>`)], {
          label: "Open the app",
          url,
        }),
      });
    }
  } catch (err) {
    console.error("Couldn't notify contractor", contractorId, change, err);
  }
}
