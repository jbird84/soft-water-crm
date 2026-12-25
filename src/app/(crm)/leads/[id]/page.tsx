import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { addressNeeded } from "@/lib/address";
import { formatDateTime, formatLongDate, todayIn } from "@/lib/dates";
import { formatPhone } from "@/lib/phone";
import { listForLead } from "@/modules/activity/service";
import { can } from "@/modules/auth/permissions";
import { requireViewer } from "@/modules/auth/viewer";
import { contractorsForJob } from "@/modules/contractors/service";
import { listContractorNotes, listJobPhotos } from "@/modules/crew/service";
import { getLead } from "@/modules/leads/service";
import { listStages } from "@/modules/pipeline/service";
import { getSettings } from "@/modules/settings/service";
import { listTasks } from "@/modules/tasks/service";
import { Badge, Card, CardHeader, PageHeader } from "@/ui/Page";
import { JobProgress } from "../../JobProgress";
import { AddTaskButton, TaskList } from "../../tasks/TaskControls";
import { Timeline } from "../../Timeline";
import { LeadActions } from "./LeadActions";
import { LeadDetailsForm } from "./LeadDetailsForm";
import { MoneyPanel } from "./MoneyPanel";
import { ScheduleCard } from "./ScheduleCard";

export const metadata: Metadata = { title: "Lead" };

const STATUS_LABELS = { open: "On the board", follow_up: "In Follow-ups", completed: "Completed" } as const;

export default async function LeadPage({ params }: PageProps<"/leads/[id]">) {
  const { id } = await params;
  const viewer = await requireViewer();
  const lead = await getLead(id, viewer);
  if (!lead) notFound();

  const [stages, coverage, activity, photos, notes, settings, tasks] = await Promise.all([
    listStages(),
    contractorsForJob({ zip: lead.contact.zip, wellWater: lead.wellWater }),
    listForLead(id),
    listJobPhotos({ leadId: id }),
    listContractorNotes(lead.contactId),
    getSettings(),
    listTasks(viewer, { leadId: id }),
  ]);
  const jobNotes = notes.filter((n) => n.leadId === id);
  const showProgress = Boolean(lead.contractor || lead.arrivedAt || photos.length || jobNotes.length);
  const stage = stages.find((s) => s.id === lead.stageId);

  return (
    <>
      <Link href={lead.status === "follow_up" ? "/follow-ups" : "/leads"} className="text-sm text-muted hover:text-ink">
        ← Back
      </Link>
      <PageHeader
        title={lead.contact.name}
        description={lead.title}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge color={lead.status === "open" ? stage?.color : undefined}>
              {lead.status === "open" ? stage?.name : STATUS_LABELS[lead.status]}
            </Badge>
            <Link href={`/customers/${lead.contactId}`} className="text-sm font-medium text-brand-strong hover:underline">
              Customer profile →
            </Link>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Contact" />
            <dl className="grid gap-4 p-5 text-sm sm:grid-cols-2">
              <Info label="Phone">
                <a href={`tel:${lead.contact.phone}`} className="text-brand-strong hover:underline">
                  {formatPhone(lead.contact.phone)}
                </a>
              </Info>
              <Info label="Email">
                {lead.contact.email ? (
                  <a href={`mailto:${lead.contact.email}`} className="text-brand-strong hover:underline">
                    {lead.contact.email}
                  </a>
                ) : (
                  "—"
                )}
              </Info>
              <Info label="Location">{[lead.contact.city, lead.contact.state].filter(Boolean).join(", ") || "—"}</Info>
              <Info label="Birthday">
                {lead.contact.birthDate ? formatLongDate(lead.contact.birthDate) : "—"}
              </Info>
              <Info label="Came in">
                {formatDateTime(lead.createdAt)} · {lead.source === "website" ? "Website" : "Added by hand"}
              </Info>
              {lead.closeNote && (
                <div className="sm:col-span-2">
                  <Info label={lead.status === "completed" ? "Completion note" : "Follow-up note"}>
                    {lead.closeNote}
                    {lead.closedAt && <span className="text-muted"> · {formatDateTime(lead.closedAt)}</span>}
                  </Info>
                </div>
              )}
            </dl>
          </Card>

          <Card>
            <CardHeader title="Job" />
            <div className="p-5">
              <LeadDetailsForm
                lead={lead}
                contractors={coverage.matches.map((m) => ({ id: m.contractor.id, name: m.contractor.name, miles: m.miles }))}
                areaKnown={coverage.areaKnown}
                canEditPrice={can(viewer, "money.view")}
              />
            </div>
          </Card>

          {showProgress && (
            <JobProgress arrivedAt={lead.arrivedAt} endedAt={lead.endedAt} photos={photos} notes={jobNotes} timeZone={settings.time_zone} />
          )}

          <Card>
            <CardHeader
              title={`Tasks (${tasks.filter((t) => !t.completedAt).length})`}
              actions={<AddTaskButton preset={{ contact: { id: lead.contactId, name: lead.contact.name }, lead: { id: lead.id, title: lead.title } }} />}
            />
            <TaskList tasks={tasks} today={todayIn(settings.time_zone)} showCustomer={false} />
          </Card>

          <Card>
            <CardHeader title="Notes and history" />
            <div className="p-5">
              <Timeline leadId={lead.id} items={activity} />
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          {lead.status !== "follow_up" && (
            <ScheduleCard
              leadId={lead.id}
              installDate={lead.installDate}
              installTime={lead.installTime}
              contractorName={lead.contractor?.name ?? null}
              ended={Boolean(lead.endedAt) || lead.status === "completed"}
              addressMissing={addressNeeded(lead.contact, "scheduling")}
              customerHref={`/customers/${lead.contactId}`}
            />
          )}
          <MoneyPanel lead={lead} canRecord={can(viewer, "payments.record")} />
          <LeadActions lead={lead} stage={stage} stages={stages} canDelete={can(viewer, "leads.delete")} />
        </div>
      </div>
    </>
  );
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-muted">{label}</dt>
      <dd className="mt-0.5 text-ink">{children}</dd>
    </div>
  );
}
