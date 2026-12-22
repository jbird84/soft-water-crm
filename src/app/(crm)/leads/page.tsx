import type { Metadata } from "next";
import { can } from "@/modules/auth/permissions";
import { requireViewer } from "@/modules/auth/viewer";
import { getBoard } from "@/modules/leads/service";
import { PageHeader } from "@/ui/Page";
import { AddLeadButton } from "./AddLeadButton";
import { Board } from "./Board";

export const metadata: Metadata = { title: "Leads" };

export default async function LeadsPage() {
  const viewer = await requireViewer();
  const { stages, leads } = await getBoard(viewer);

  return (
    <>
      <PageHeader
        title="Leads"
        description="Drag a card to move it. Website orders land in Unpaid and move to Paid on their own when Stripe confirms the payment."
        actions={<AddLeadButton canSetPrice={can(viewer, "money.view")} />}
      />
      <Board stages={stages} leads={leads} />
    </>
  );
}
