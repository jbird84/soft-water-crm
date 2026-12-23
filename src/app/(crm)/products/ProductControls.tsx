"use client";

import { useActionState, useState, useTransition } from "react";
import { addProductAction, deleteProductAction, updateProductAction } from "@/modules/products/actions";
import type { Billing, Product } from "@/modules/products/service";
import { Button } from "@/ui/Button";
import { Field, FormError, Input, Select, Textarea } from "@/ui/Field";
import { ImageInput } from "@/ui/ImageInput";
import { Modal, type Resettable, withReset } from "@/ui/Modal";

/** "Add product" when no product is given, otherwise "Edit". */
export const ProductButton = withReset(function ProductButton({
  product,
  canEditPrice,
  canDelete, reset }: {
  product?: Product;
  canEditPrice: boolean;
  canDelete: boolean;
} & Resettable) {
  const [open, setOpen] = useState(false);
  const [billing, setBilling] = useState<Billing>(product?.billing ?? "one_time");
  const [deleting, startDelete] = useTransition();
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [state, action, pending] = useActionState(async (prev: unknown, form: FormData) => {
    const result = await (product ? updateProductAction : addProductAction)(prev, form);
    if (result.ok) reset();
    return result;
  }, null);
  const priceLocked = Boolean(product) && !canEditPrice;

  return (
    <>
      <Button size={product ? "sm" : "md"} variant={product ? "secondary" : "primary"} onClick={() => setOpen(true)}>
        {product ? "Edit" : "Add product"}
      </Button>
      <Modal open={open} onClose={() => reset()} title={product ? `Edit ${product.name}` : "Add a product"}>
        <form action={action} className="space-y-4">
          {product && <input type="hidden" name="id" value={product.id} />}
          <ImageInput path={product?.imagePath} name={product?.name ?? "Product"} kind="product" />
          <Field label="Name">
            <Input name="name" defaultValue={product?.name} placeholder="Salt (40 lb bag)" required />
          </Field>
          <Field label="Description">
            <Textarea name="description" defaultValue={product?.description} className="min-h-16" />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Price" hint={priceLocked ? "Only an admin can change the price" : undefined}>
              <Input
                name="price"
                inputMode="decimal"
                defaultValue={product ? (product.priceCents / 100).toFixed(2) : ""}
                readOnly={priceLocked}
                required
              />
            </Field>
            <Field label="Sold as">
              <Select name="billing" value={billing} onChange={(e) => setBilling(e.target.value as Billing)}>
                <option value="one_time">One-time</option>
                <option value="recurring">Repeating</option>
              </Select>
            </Field>
          </div>
          {billing === "recurring" && (
            <Field label="Repeats every" hint="Customers pick how many each time, e.g. 3 bags">
              <Select name="intervalMonths" defaultValue={product?.intervalMonths ?? 1}>
                {[1, 2, 3, 4, 6, 12].map((n) => (
                  <option key={n} value={n}>
                    {n === 1 ? "Month" : `${n} months`}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {product && (
            <label className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" name="active" defaultChecked={product.active} className="size-4 accent-brand-strong" />
              Active (can be added to customers)
            </label>
          )}
          <FormError message={(state && !state.ok ? state.error : null) ?? deleteError} />
          <div className="flex items-center justify-between gap-2">
            {product && canDelete ? (
              <Button
                variant="ghost"
                className="text-danger"
                disabled={deleting}
                onClick={() => {
                  if (!confirm(`Delete ${product.name}?`)) return;
                  startDelete(async () => {
                    const result = await deleteProductAction(product.id);
                    if (result.ok) reset();
                    else setDeleteError(result.error);
                  });
                }}
              >
                Delete
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => reset()}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                Save
              </Button>
            </div>
          </div>
        </form>
      </Modal>
    </>
  );
});

