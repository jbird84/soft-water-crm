"use server";

import { revalidatePath } from "next/cache";
import { attempt } from "@/lib/result";
import { authorize } from "../auth/viewer";
import * as contractors from "./service";

const fields = (form: FormData) => ({
  name: String(form.get("name") ?? ""),
  phone: String(form.get("phone") ?? ""),
  email: String(form.get("email") ?? ""),
});

export async function addContractorAction(_prev: unknown, form: FormData) {
  return attempt(async () => {
    await authorize("contractors.manage");
    await contractors.addContractor(fields(form));
    revalidatePath("/", "layout");
  });
}

export async function updateContractorAction(_prev: unknown, form: FormData) {
  return attempt(async () => {
    await authorize("contractors.manage");
    await contractors.updateContractor(String(form.get("id")), { ...fields(form), active: form.get("active") === "on" });
    revalidatePath("/", "layout");
  });
}

export async function deleteContractorAction(id: string) {
  return attempt(async () => {
    await authorize("contractors.manage");
    await contractors.deleteContractor(id);
    revalidatePath("/", "layout");
  });
}
