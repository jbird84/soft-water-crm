import type { Metadata } from "next";
import Link from "next/link";
import { formatDateTime } from "@/lib/dates";
import { formatPhone } from "@/lib/phone";
import { requireViewer } from "@/modules/auth/viewer";
import { listCustomers } from "@/modules/contacts/service";
import { Card, EmptyState, PageHeader } from "@/ui/Page";
import { SearchBox } from "../SearchBox";

export const metadata: Metadata = { title: "Customers" };

export default async function CustomersPage({ searchParams }: PageProps<"/customers">) {
  const { q } = await searchParams;
  const search = typeof q === "string" ? q : "";
  await requireViewer();
  const customers = await listCustomers(search);

  return (
    <>
      <PageHeader
        title="Customers"
        description="Everyone with a completed job. One profile per phone number, so repeat jobs stay together."
      />
      <div className="mb-4">
        <SearchBox placeholder="Search name, phone, email or city" />
      </div>
      {customers.length === 0 ? (
        <EmptyState title={search ? "No matches" : "No customers yet"}>
          {!search && "Customers show up here when their job is completed from the Installed column."}
        </EmptyState>
      ) : (
        <Card>
          <ul className="divide-y divide-border">
            {customers.map((c) => (
              <li key={c.id}>
                <Link href={`/customers/${c.id}`} className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 hover:bg-surface-muted">
                  <div>
                    <p className="font-semibold text-ink">{c.name}</p>
                    <p className="text-sm text-muted">
                      {formatPhone(c.phone)}
                      {c.city && ` · ${[c.city, c.state].filter(Boolean).join(", ")}`}
                    </p>
                  </div>
                  {c.customerSince && <p className="text-xs text-muted">Customer since {formatDateTime(c.customerSince)}</p>}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
