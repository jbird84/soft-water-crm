"use server";

import { revalidatePath } from "next/cache";
import { commitImage, deleteImage, imageFromForm } from "@/lib/server/images";
import { attempt } from "@/lib/result";
import { authorize } from "../auth/viewer";
import * as contractors from "./service";

const fields = (form: FormData): contractors.ContractorInput => ({
  name: String(form.get("name") ?? ""),
  phone: String(form.get("phone") ?? ""),
  email: String(form.get("email") ?? ""),
  zip: String(form.get("zip") ?? ""),
  radiusMiles: Number(form.get("radiusMiles")),
  wellInstalls: form.get("wellInstalls") === "on",
});

export async function addContractorAction(_prev: unknown, form: FormData) {
  return attempt(async () => {
    await authorize("contractors.manage");
    const input = fields(form);
    await contractors.addContractor(input, await imageFromForm(form, "contractors"));
    revalidatePath("/", "layout");
  });
}

export async function updateContractorAction(_prev: unknown, form: FormData) {
  return attempt(async () => {
    await authorize("contractors.manage");
    const id = String(form.get("id"));
    const input = { ...fields(form), active: form.get("active") === "on" };
    const oldImage = await contractors.getContractorImage(id);
    const image = await imageFromForm(form, "contractors");
    await contractors.updateContractor(id, input, image);
    await commitImage(oldImage, image);
    revalidatePath("/", "layout");
  });
}

export async function deleteContractorAction(id: string) {
  return attempt(async () => {
    await authorize("contractors.manage");
    await deleteImage(await contractors.deleteContractor(id));
    revalidatePath("/", "layout");
  });
}
