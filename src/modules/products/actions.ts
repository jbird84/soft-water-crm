"use server";

import { revalidatePath } from "next/cache";
import { parseDollars } from "@/lib/money";
import { commitImage, deleteImage, imageFromForm } from "@/lib/server/images";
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
    const input = fields(form);
    await products.addProduct(input, await imageFromForm(form, "products"));
    revalidatePath("/products");
  });
}

/** Anyone can edit; only admins can change an existing price. */
export async function updateProductAction(_prev: unknown, form: FormData) {
  return attempt(async () => {
    const viewer = await authorize();
    const id = String(form.get("id"));
    const input = { ...fields(form), active: form.get("active") === "on" };
    const oldImage = await products.getProductImage(id);
    const image = await imageFromForm(form, "products");
    await products.updateProduct(id, input, { keepPrice: !can(viewer, "products.editPrice"), image });
    await commitImage(oldImage, image);
    revalidatePath("/products");
  });
}

export async function deleteProductAction(id: string) {
  return attempt(async () => {
    await authorize("products.delete");
    await deleteImage(await products.deleteProduct(id));
    revalidatePath("/products");
  });
}
