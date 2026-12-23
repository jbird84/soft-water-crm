"use server";

import { revalidatePath } from "next/cache";
import { attempt } from "@/lib/result";
import { authorize } from "../auth/viewer";
import * as customerProducts from "./service";

/** Anyone can add a product to a customer. */
export async function addCustomerProductAction(_prev: unknown, form: FormData) {
  return attempt(async () => {
    const viewer = await authorize();
    await customerProducts.addCustomerProduct(viewer, {
      contactId: String(form.get("contactId") ?? ""),
      productId: String(form.get("productId") ?? ""),
      quantity: Number(form.get("quantity")),
      firstArrival: String(form.get("firstArrival") ?? ""),
      note: String(form.get("note") ?? ""),
    });
    revalidatePath("/", "layout");
  });
}

export async function cancelCustomerProductAction(id: string) {
  return attempt(async () => {
    const viewer = await authorize();
    await customerProducts.cancelCustomerProduct(viewer, id);
    revalidatePath("/", "layout");
  });
}

export async function setShippedAction(customerProductId: string, arrival: string, shipped: boolean) {
  return attempt(async () => {
    const viewer = await authorize();
    await customerProducts.setShipped(viewer, customerProductId, arrival, shipped);
    revalidatePath("/", "layout");
  });
}
