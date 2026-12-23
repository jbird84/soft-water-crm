"use server";

import { revalidatePath } from "next/cache";
import { commitImage, deleteImage, imageFromForm } from "@/lib/server/images";
import { attempt, UserError } from "@/lib/result";
import { authorize } from "../auth/viewer";
import { sendAppInvite } from "../notify/invite";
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

// ─── Contractor app sign-in (admins only) ───────────────────────────────────

/** Turns on app access or resets the password; sends the setup email when asked. */
export async function setAppPasswordAction(id: string, password: string, sendInvite: boolean) {
  return attempt(async () => {
    await authorize("contractors.manage");
    await contractors.setAppPassword(id, password);
    revalidatePath("/", "layout");
    if (sendInvite) await inviteOrExplain(id);
  });
}

export async function sendAppInviteAction(id: string) {
  return attempt(async () => {
    await authorize("contractors.manage");
    await inviteOrExplain(id);
  });
}

export async function removeAppAccessAction(id: string) {
  return attempt(async () => {
    await authorize("contractors.manage");
    await contractors.removeAppAccess(id);
    revalidatePath("/", "layout");
  });
}

async function inviteOrExplain(id: string) {
  const contractor = await contractors.getContractorContact(id);
  if (!contractor?.email) throw new UserError("Add their email first.");
  if (!contractor.appAccess) throw new UserError("Set their password first.");
  try {
    await sendAppInvite({ name: contractor.name, email: contractor.email });
  } catch (err) {
    if (err instanceof UserError) throw err;
    console.error("Invite email failed", err);
    throw new UserError("The email didn't go out. Try Send setup email again.");
  }
}
