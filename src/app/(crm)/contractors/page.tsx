import type { Metadata } from "next";
import { formatPhone } from "@/lib/phone";
import { can } from "@/modules/auth/permissions";
import { requireViewer } from "@/modules/auth/viewer";
import { listContractors } from "@/modules/contractors/service";
import { Badge, Card, EmptyState, PageHeader } from "@/ui/Page";
import { ContractorButton } from "./ContractorControls";

export const metadata: Metadata = { title: "Contractors" };

export default async function ContractorsPage() {
  const viewer = await requireViewer();
  const manage = can(viewer, "contractors.manage");
  const contractors = await listContractors();

  return (
    <>
      <PageHeader
        title="Contractors"
        description="Installers you assign jobs to on a lead. They can't sign in to the CRM; the contractor app comes next."
        actions={manage && <ContractorButton />}
      />
      {contractors.length === 0 ? (
        <EmptyState title="No contractors yet">{manage && "Add one, then assign them on any lead."}</EmptyState>
      ) : (
        <Card>
          <ul className="divide-y divide-border">
            {contractors.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div>
                  <p className="font-medium text-ink">{c.name}</p>
                  <p className="text-sm text-muted">
                    {[c.phone && formatPhone(c.phone), c.email].filter(Boolean).join(" · ") || "No contact info"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge>
                    {c.openJobs} open job{c.openJobs === 1 ? "" : "s"}
                  </Badge>
                  {!c.active && <Badge>Turned off</Badge>}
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
