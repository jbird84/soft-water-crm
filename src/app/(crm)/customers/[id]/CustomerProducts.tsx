"use client";

import { useActionState, useState, useTransition } from "react";
import { formatDay } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { addCustomerProductAction, cancelCustomerProductAction } from "@/modules/customer-products/actions";
import { Button } from "@/ui/Button";
import { Field, FormError, Input, Select, Textarea } from "@/ui/Field";
import { Modal, type Resettable, withReset } from "@/ui/Modal";
import { Badge } from "@/ui/Page";

/** Browser-safe shape: price only when the viewer may see money. */
export type CustomerProductItem = {
  id: string;
  productName: string;
  scheduleLabel: string;
  quantity: number;
  totalCents: number | null;
  nextArrival: string | null;
  cancelledAt: string | null;
  note: string | null;
};

export type ProductOption = { id: string; name: string; scheduleLabel: string };

export function CustomerProductList({ items }: { items: CustomerProductItem[] }) {
  if (items.length === 0) return <p className="px-5 py-4 text-sm text-muted">No products yet.</p>;
  return (
    <ul className="divide-y divide-border">
      {items.map((item) => (
        <CustomerProductRow key={item.id} item={item} />
      ))}
    </ul>
  );
}

function CustomerProductRow({ item }: { item: CustomerProductItem }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const done = Boolean(item.cancelledAt) || !item.nextArrival;

  return (
    <li className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3 ${done ? "opacity-60" : ""}`}>
      <div className="min-w-0">
        <p className="font-medium text-ink">
          {item.quantity} × {item.productName}
          {item.totalCents !== null && <span className="font-normal text-muted"> · {formatCents(item.totalCents)}</span>}
        </p>
        <p className="text-xs text-muted">
          {item.scheduleLabel}
          {item.cancelledAt ? " · Cancelled" : item.nextArrival ? ` · Next arrives ${formatDay(item.nextArrival)}` : " · Delivered"}
        </p>
        {item.note && <p className="mt-1 text-sm text-body">{item.note}</p>}
        <FormError message={error} />
      </div>
      {item.cancelledAt ? (
        <Badge>Cancelled</Badge>
      ) : (
        item.nextArrival && (
          <Button
            size="sm"
            variant="ghost"
            className="text-danger"
            disabled={pending}
            onClick={() => {
              if (!confirm(`Cancel ${item.productName}? It comes off the calendar and the ship list.`)) return;
              start(async () => {
                const result = await cancelCustomerProductAction(item.id);
                setError(result.ok ? null : result.error);
              });
            }}
          >
            Cancel
          </Button>
        )
      )}
    </li>
  );
}

export const AddCustomerProductButton = withReset(function AddCustomerProductButton({
  contactId,
  products,
  defaultArrival, reset }: {
  contactId: string;
  products: ProductOption[];
  defaultArrival: string;
} & Resettable) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(async (prev: unknown, form: FormData) => {
    const result = await addCustomerProductAction(prev, form);
    if (result.ok) reset();
    return result;
  }, null);

  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        Add product
      </Button>
      <Modal open={open} onClose={() => reset()} title="Add a product">
        {products.length === 0 ? (
          <p className="text-sm text-muted">There are no products turned on yet. Add one on the Products tab first.</p>
        ) : (
          <form action={action} className="space-y-4">
            <input type="hidden" name="contactId" value={contactId} />
            <Field label="Product">
              <Select name="productId" required>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.scheduleLabel})
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="How many">
                <Input name="quantity" type="number" min={1} max={99} defaultValue={1} required />
              </Field>
              <Field label="Arrives by" hint="Ships 2 weeks before">
                <Input name="firstArrival" type="date" defaultValue={defaultArrival} required />
              </Field>
            </div>
            <Field label="Note (optional)">
              <Textarea name="note" className="min-h-16" placeholder="Leave at the side door" />
            </Field>
            <FormError message={state && !state.ok ? state.error : null} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => reset()}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                Add
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
});

