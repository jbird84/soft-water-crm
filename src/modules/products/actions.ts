"use server";

import { revalidatePath } from "next/cache";
import { parseDollars } from "@/lib/money";
import { attempt, UserError } from "@/lib/result";
import { can } from "../auth/permissions";
import { authorize } from "../auth/viewer";
import * as products from "./service";

function fields(form: FormData): products.ProductInput {
  const price = parseDollars(String(form.get("price") ?? ""));
  if (price === null) throw new UserError("Enter the price like 12 or 12.50.");
  const billing = form.get("billing") === "recurring" ? "recurring" : "one_time";
  return {
    name: String(form.get("name") ?? ""),
    description: String(form.get("description") ?? ""),
    priceCents: price,
    billing,
    intervalMonths: billing === "recurring" ? Number(form.get("intervalMonths")) : null,
  };
}

/** Anyone can add products. */
export async function addProductAction(_prev: unknown, form: FormData) {
  return attempt(async () => {
    await authorize();
    await products.addProduct(fields(form));
    revalidatePath("/products");
  });
}

/** Anyone can edit; only admins can change an existing price. */
export async function updateProductAction(_prev: unknown, form: FormData) {
  return attempt(async () => {
    const viewer = await authorize();
    await products.updateProduct(
      String(form.get("id")),
      { ...fields(form), active: form.get("active") === "on" },
      { keepPrice: !can(viewer, "products.editPrice") },
    );
    revalidatePath("/products");
  });
}

export async function deleteProductAction(id: string) {
  return attempt(async () => {
    await authorize("products.delete");
    await products.deleteProduct(id);
    revalidatePath("/products");
  });
}
