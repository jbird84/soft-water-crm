import type { Metadata } from "next";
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
                  <Avatar path={c.imagePath} name={c.name} />
                  <div className="min-w-0">
                    <p className="font-medium text-ink">{c.name}</p>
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
                  <Badge>
                    {c.openJobs} open job{c.openJobs === 1 ? "" : "s"}
                  </Badge>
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
