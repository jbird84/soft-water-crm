import type { Metadata } from "next";
import { formatCents } from "@/lib/money";
import { can } from "@/modules/auth/permissions";
import { requireViewer } from "@/modules/auth/viewer";
import { billingLabel, listProducts } from "@/modules/products/service";
import { ProductThumb } from "@/ui/Avatar";
import { Badge, Card, EmptyState, PageHeader } from "@/ui/Page";
import { ProductButton } from "./ProductControls";

export const metadata: Metadata = { title: "Products" };

export default async function ProductsPage() {
  const viewer = await requireViewer();
  const products = await listProducts();
  const permissions = { canEditPrice: can(viewer, "products.editPrice"), canDelete: can(viewer, "products.delete") };

  return (
    <>
      <PageHeader
        title="Products"
        description="Things you sell after the install: one-time items like a filter, or repeating ones like salt."
        actions={<ProductButton {...permissions} />}
      />
      {products.length === 0 ? (
        <EmptyState title="No products yet">Add one to start selling it to customers.</EmptyState>
      ) : (
        <Card>
          <ul className="divide-y divide-border">
            {products.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="flex min-w-0 items-center gap-3">
                  <ProductThumb path={p.imagePath} name={p.name} size="lg" />
                  <div className="min-w-0">
                    <p className="font-medium text-ink">{p.name}</p>
                    {p.description && <p className="text-sm text-muted">{p.description}</p>}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-ink">{formatCents(p.priceCents)}</span>
                  <Badge color={p.billing === "recurring" ? "#4a7fe0" : undefined}>{billingLabel(p)}</Badge>
                  {!p.active && <Badge>Turned off</Badge>}
                  <ProductButton product={p} {...permissions} />
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
