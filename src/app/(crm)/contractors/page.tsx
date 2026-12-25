import type { Metadata } from "next";
import Link from "next/link";
import { formatPhone } from "@/lib/phone";
import { can } from "@/modules/auth/permissions";
import { requireViewer } from "@/modules/auth/viewer";
import { listContractors } from "@/modules/contractors/service";
import { Avatar } from "@/ui/Avatar";
import { Badge, Card, EmptyState, PageHeader } from "@/ui/Page";
import { AppAccessButton, ContractorButton } from "./ContractorControls";

export const metadata: Metadata = { title: "Contractors" };

export default async function ContractorsPage() {
  const viewer = await requireViewer();
  const manage = can(viewer, "contractors.manage");
  const contractors = await listContractors();

  return (
    <>
      <PageHeader
        title="Contractors"
        description="Installers you assign jobs to on a lead. A lead only offers contractors whose travel area covers it. They can't sign in to the CRM; with App access they use the job app on their phone."
        actions={manage && <ContractorButton />}
      />
      {contractors.length === 0 ? (
        <EmptyState title="No contractors yet">{manage && "Add one, then assign them on any lead."}</EmptyState>
      ) : (
        <Card>
          <ul className="divide-y divide-border">
            {contractors.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="flex min-w-0 items-center gap-3">
                  <Link href={`/contractors/${c.id}`} aria-hidden="true" tabIndex={-1}>
                    <Avatar path={c.imagePath} name={c.name} />
                  </Link>
                  <div className="min-w-0">
                    <Link href={`/contractors/${c.id}`} className="font-medium text-ink hover:underline">
                      {c.name}
                    </Link>
                    <p className="text-sm text-muted">
                      {[c.phone && formatPhone(c.phone), c.email].filter(Boolean).join(" · ") || "No contact info"}
                    </p>
                    <p className="text-sm text-muted">
                      {c.zip ? `${c.city}, ${c.state} ${c.zip} · up to ${c.radiusMiles} mi` : "No service area yet. Edit to add their ZIP."}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {c.wellInstalls && <Badge color="#4a7fe0">Well installs</Badge>}
                  <Link href={`/contractors/${c.id}`} className="text-sm font-medium text-brand-strong hover:underline">
                    {c.openJobs} open job{c.openJobs === 1 ? "" : "s"} · Jobs and stats ›
                  </Link>
                  {c.appAccess && <Badge color="#3f7f6c">Job app</Badge>}
                  {!c.active && <Badge>Turned off</Badge>}
                  {manage && <AppAccessButton contractor={c} />}
                  {manage && <ContractorButton contractor={c} />}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
