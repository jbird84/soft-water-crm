"use server";

import { revalidatePath } from "next/cache";
import { attempt } from "@/lib/result";
import { authorize } from "../auth/viewer";
import { updateContact } from "./service";

export async function updateContactAction(_prev: unknown, form: FormData) {
  return attempt(async () => {
    await authorize();
    const get = (key: string) => String(form.get(key) ?? "");
    await updateContact(get("id"), {
      name: get("name"),
      phone: get("phone"),
      email: get("email"),
      address: get("address"),
      city: get("city"),
      state: get("state"),
      zip: get("zip"),
      birthDate: get("birthDate"),
    });
    revalidatePath("/", "layout");
    return "Saved.";
  });
}
