import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatDateTime, formatDay, todayIn } from "@/lib/dates";
import { formatWindow, JOB_TYPES, type JobType } from "@/lib/jobs";
import { formatPhone } from "@/lib/phone";
import { can } from "@/modules/auth/permissions";
import { requireViewer } from "@/modules/auth/viewer";
import { getContractor } from "@/modules/contractors/service";
import { listAssignedJobs, listFinishedJobs } from "@/modules/crew/service";
import { getSettings } from "@/modules/settings/service";
import { Avatar } from "@/ui/Avatar";
import { JobStats } from "@/ui/JobStats";
import { Badge, Card, CardHeader, EmptyState } from "@/ui/Page";
import { AppAccessButton, ContractorButton } from "../ContractorControls";

export const metadata: Metadata = { title: "Contractor" };

const jobLabel = (type: JobType | null, title: string) => (type ? JOB_TYPES[type].label : title);

/** How long they were there, from "I've Arrived" to "End Job". */
function timeOnSite(from: string | null, to: string): string | null {
  if (!from || to.length <= 10) return null;
  const minutes = Math.round((Date.parse(to) - Date.parse(from)) / 60_000);
  if (!(minutes > 0)) return null;
  return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export default async function ContractorPage({ params }: PageProps<"/contractors/[id]">) {
  const { id } = await params;
  const viewer = await requireViewer();
  const contractor = await getContractor(id);
  if (!contractor) notFound();

  const { time_zone } = await getSettings();
  const [open, finished] = await Promise.all([listAssignedJobs(id), listFinishedJobs(id, time_zone)]);
  const manage = can(viewer, "contractors.manage");
  const today = todayIn(time_zone);
  const c = contractor;

  return (
    <>
      <Link href="/contractors" className="text-sm font-medium text-brand-strong hover:underline">
        ‹ All contractors
      </Link>

      <div className="mt-3 mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <Avatar path={c.imagePath} name={c.name} size="lg" />
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold text-ink">{c.name}</h1>
            <p className="text-sm text-muted">{[c.phone && formatPhone(c.phone), c.email].filter(Boolean).join(" · ") || "No contact info"}</p>
            <p className="text-sm text-muted">{c.zip ? `${c.city}, ${c.state} ${c.zip} · up to ${c.radiusMiles} mi` : "No service area yet."}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {c.wellInstalls && <Badge color="#4a7fe0">Well installs</Badge>}
              {c.appAccess && <Badge color="#3f7f6c">Job app</Badge>}
              {!c.active && <Badge>Turned off</Badge>}
            </div>
          </div>
        </div>
        {manage && (
          <div className="flex flex-wrap gap-2">
            <AppAccessButton contractor={c} />
            <ContractorButton contractor={c} />
          </div>
        )}
      </div>

      <h2 className="mb-3 text-lg font-semibold text-ink">Jobs finished</h2>
      <JobStats finished={finished.map((j) => ({ date: j.date, type: j.jobType }))} timeZone={time_zone} />

      <div className="mt-6 space-y-6">
        <Card>
          <CardHeader title={`Open jobs (${open.length})`} />
          {open.length === 0 ? (
            <p className="px-5 py-4 text-sm text-muted">Nothing assigned right now.</p>
          ) : (
            <ul className="divide-y divide-border">
              {open.map((job) => (
                <li key={job.id}>
                  <Link href={`/leads/${job.id}`} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 hover:bg-surface-muted">
                    <span className="min-w-0">
                      <span className="block font-medium text-ink">{job.contact.name}</span>
                      <span className="block text-sm text-muted">
                        {jobLabel(job.jobType, job.title)}
                        {job.contact.city && ` · ${job.contact.city}`}
                      </span>
                    </span>
                    <span className="flex items-center gap-2 text-sm text-body">
                      {job.arrivedAt ? (
                        <Badge color="#d9822b">On site</Badge>
                      ) : job.installDate && job.installDate < today ? (
                        <Badge color="#c2410c">Past date</Badge>
                      ) : null}
                      {job.installDate ? formatDay(job.installDate) : "No date yet"}
                      {job.installTime && ` · ${formatWindow(job.installTime)}`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {finished.length === 0 ? (
          <EmptyState title="No finished jobs yet">Jobs show up here when they end them in the job app, or when you complete a job they&apos;re on.</EmptyState>
        ) : (
          <Card>
            <CardHeader title={`Completed jobs (${finished.length})`} />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-5 py-2 font-medium">Finished</th>
                    <th className="px-5 py-2 font-medium">Customer</th>
                    <th className="px-5 py-2 font-medium">Job</th>
                    <th className="px-5 py-2 font-medium">Time on site</th>
                    <th className="px-5 py-2 font-medium">Photos</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {[...finished].reverse().map((job) => (
                    <tr key={job.id} className="hover:bg-surface-muted">
                      <td className="whitespace-nowrap px-5 py-3 text-body">
                        <Link href={`/leads/${job.id}`} className="hover:underline">
                          {job.finishedAt.length > 10 ? formatDateTime(job.finishedAt, time_zone) : formatDay(job.date)}
                        </Link>
                      </td>
                      <td className="px-5 py-3">
                        <Link href={`/customers/${job.contact.id}`} className="font-medium text-ink hover:underline">
                          {job.contact.name}
                        </Link>
                        {job.contact.city && <span className="block text-xs text-muted">{job.contact.city}</span>}
                      </td>
                      <td className="px-5 py-3">
                        <Link href={`/leads/${job.id}`} className="inline-flex items-center gap-2 text-body hover:underline">
                          <span className="size-2.5 shrink-0 rounded-full" style={{ background: job.jobType ? JOB_TYPES[job.jobType].color : "#94a3b8" }} />
                          {jobLabel(job.jobType, job.title)}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-body">{timeOnSite(job.arrivedAt, job.finishedAt) ?? "–"}</td>
                      <td className="px-5 py-3 text-body">{job.photos || "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </>
  );
}
