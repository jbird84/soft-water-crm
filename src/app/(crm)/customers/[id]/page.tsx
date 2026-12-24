import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { addDays, formatDateTime, formatDay, todayIn } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { listForContact } from "@/modules/activity/service";
import { can } from "@/modules/auth/permissions";
import { requireViewer } from "@/modules/auth/viewer";
import { getContact } from "@/modules/contacts/service";
import { listContractorNotes, listJobPhotos } from "@/modules/crew/service";
import { listForContact as listProductsForContact, upcomingArrival } from "@/modules/customer-products/service";
import { SHIP_DAYS_BEFORE_ARRIVAL } from "@/modules/customer-products/schedule";
import { listLeadsForContact } from "@/modules/leads/service";
import { listPaymentsForContact, PAYMENT_KIND_LABELS } from "@/modules/payments/service";
import { billingLabel, listProducts } from "@/modules/products/service";
import { getSettings } from "@/modules/settings/service";
import { listTasks } from "@/modules/tasks/service";
import { Badge, Card, CardHeader, PageHeader } from "@/ui/Page";
import { CustomerJobPhotos } from "../../JobProgress";
import { AddTaskButton, TaskList } from "../../tasks/TaskControls";
import { Timeline } from "../../Timeline";
import { ContactForm } from "./ContactForm";
import { AddCustomerProductButton, CustomerProductList } from "./CustomerProducts";

export const metadata: Metadata = { title: "Customer" };

const STATUS = {
  open: { label: "On the board", color: "#5b8def" },
  follow_up: { label: "Follow-up", color: "#94a3b8" },
  completed: { label: "Completed", color: "#3f7f6c" },
} as const;

export default async function CustomerPage({ params }: PageProps<"/customers/[id]">) {
  const { id } = await params;
  const viewer = await requireViewer();
  const contact = await getContact(id);
  if (!contact) notFound();

  const showMoney = can(viewer, "money.view");
  const [leads, activity, payments, customerProducts, products, settings, contractorNotes, tasks, photos] = await Promise.all([
    listLeadsForContact(id, viewer),
    listForContact(id),
    showMoney ? listPaymentsForContact(id) : Promise.resolve([]),
    listProductsForContact(id),
    listProducts(),
    getSettings(),
    listContractorNotes(id),
    listTasks(viewer, { contactId: id }),
    listJobPhotos({ contactId: id }),
  ]);
  const today = todayIn(settings.time_zone);
  const productItems = customerProducts.map((p) => ({
    id: p.id,
    productName: p.productName,
    scheduleLabel: p.scheduleLabel,
    quantity: p.quantity,
    totalCents: showMoney ? p.priceCents * p.quantity : null,
    nextArrival: upcomingArrival(p, today),
    cancelledAt: p.cancelledAt,
    note: p.note,
  }));
  const productOptions = products.filter((p) => p.active).map((p) => ({ id: p.id, name: p.name, scheduleLabel: billingLabel(p) }));

  return (
    <>
      <Link href="/customers" className="text-sm text-muted hover:text-ink">
        ← Customers
      </Link>
      <PageHeader
        title={contact.name}
        description={
          contact.customerSince ? `Customer since ${formatDateTime(contact.customerSince)}` : "Not a customer yet (becomes one when a job is scheduled)"
        }
        actions={contact.hasCardOnFile ? <Badge color="#3f7f6c">Card on file</Badge> : undefined}
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_24rem]">
        <div className="space-y-6">
          <Card>
            <CardHeader title={`Jobs (${leads.length})`} />
            <ul className="divide-y divide-border">
              {leads.map((lead) => (
                <li key={lead.id}>
                  <Link href={`/leads/${lead.id}`} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 hover:bg-surface-muted">
                    <div>
                      <p className="font-medium text-ink">{lead.title}</p>
                      <p className="text-xs text-muted">
                        Came in {formatDateTime(lead.createdAt)}
                        {lead.installDate && ` · Install ${formatDay(lead.installDate)}`}
                      </p>
                      {lead.closeNote && <p className="mt-1 text-sm text-body">“{lead.closeNote}”</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      {lead.money.dueCents > 0 && lead.status !== "follow_up" && (
                        <span className="text-xs font-semibold text-warning">{formatCents(lead.money.dueCents)} due</span>
                      )}
                      <Badge color={STATUS[lead.status].color}>{STATUS[lead.status].label}</Badge>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <CardHeader
              title={`Tasks (${tasks.filter((t) => !t.completedAt).length})`}
              actions={<AddTaskButton preset={{ contact: { id, name: contact.name } }} />}
            />
            <TaskList tasks={tasks} today={today} showCustomer={false} />
          </Card>

          <Card>
            <CardHeader
              title="Products"
              actions={
                <AddCustomerProductButton
                  contactId={id}
                  products={productOptions}
                  defaultArrival={addDays(today, SHIP_DAYS_BEFORE_ARRIVAL)}
                />
              }
            />
            <CustomerProductList items={productItems} />
          </Card>

          {showMoney && (
            <Card>
              <CardHeader title="Payments" />
              {payments.length === 0 ? (
                <p className="px-5 py-4 text-sm text-muted">No payments yet.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {payments.map((p) => (
                    <li key={p.id} className="flex justify-between gap-2 px-5 py-3 text-sm">
                      <div>
                        <p className="font-medium text-ink">
                          {PAYMENT_KIND_LABELS[p.kind]} · {p.method === "stripe" ? "Card" : p.method}
                        </p>
                        <p className="text-xs text-muted">
                          {formatDateTime(p.createdAt)}
                          {p.note && ` · ${p.note}`}
                        </p>
                      </div>
                      <p className="font-semibold text-ink">{formatCents(p.amountCents)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}

          <Card>
            <CardHeader title={`Contractor Notes (${contractorNotes.length})`} />
            {contractorNotes.length === 0 ? (
              <p className="px-5 py-4 text-sm text-muted">Notes contractors leave in the app show up here.</p>
            ) : (
              <ul className="divide-y divide-border">
                {contractorNotes.map((n) => (
                  <li key={n.id} className="px-5 py-3">
                    <p className="whitespace-pre-wrap text-sm text-ink">{n.body}</p>
                    <p className="mt-1 text-xs text-muted">
                      <span className="font-semibold text-body">{n.contractorName ?? "Contractor"}</span> ·{" "}
                      {formatDateTime(n.writtenAt, settings.time_zone)}
                      {n.leadId && (
                        <>
                          {" · "}
                          <Link href={`/leads/${n.leadId}`} className="hover:underline">
                            {n.job ?? "Job"}
                          </Link>
                        </>
                      )}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <CustomerJobPhotos photos={photos} timeZone={settings.time_zone} />

          <Card>
            <CardHeader title="Notes and history" />
            <div className="p-5">
              <Timeline items={activity} />
            </div>
          </Card>
        </div>

        <Card className="self-start">
          <CardHeader title="Contact details" />
          <div className="p-5">
            <ContactForm contact={contact} />
          </div>
        </Card>
      </div>
    </>
  );
}
