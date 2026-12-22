import type { Metadata } from "next";
import Link from "next/link";
import { formatDateTime } from "@/lib/dates";
import { formatPhone } from "@/lib/phone";
import { requireViewer } from "@/modules/auth/viewer";
import { listFollowUps } from "@/modules/leads/service";
import { Card, EmptyState, PageHeader } from "@/ui/Page";
import { SearchBox } from "../SearchBox";

export const metadata: Metadata = { title: "Follow-ups" };

export default async function FollowUpsPage({ searchParams }: PageProps<"/follow-ups">) {
  const { q } = await searchParams;
  const search = typeof q === "string" ? q : "";
  const viewer = await requireViewer();
  const leads = await listFollowUps(viewer, search);

  return (
    <>
      <PageHeader
        title="Follow-ups"
        description="People who didn't go ahead. Reach back out later: open one to add a note or put them back on the board."
      />
      <div className="mb-4">
        <SearchBox placeholder="Search name, phone, job or note" />
      </div>
      {leads.length === 0 ? (
        <EmptyState title={search ? "No matches" : "No follow-ups yet"}>
          {!search && "When a lead is moved to Follow-ups from the board, it shows up here with its note."}
        </EmptyState>
      ) : (
        <Card>
          <ul className="divide-y divide-border">
            {leads.map((lead) => (
              <li key={lead.id}>
                <Link href={`/leads/${lead.id}`} className="block px-5 py-4 hover:bg-surface-muted">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-semibold text-ink">{lead.contact.name}</p>
                    <p className="text-xs text-muted">{lead.closedAt && formatDateTime(lead.closedAt)}</p>
                  </div>
                  <p className="text-sm text-muted">
                    {formatPhone(lead.contact.phone)} · {lead.title}
                  </p>
                  {lead.closeNote && <p className="mt-1 text-sm text-body">“{lead.closeNote}”</p>}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
