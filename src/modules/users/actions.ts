"use server";

import { revalidatePath } from "next/cache";
import { commitImage, deleteImage, imageFromForm } from "@/lib/server/images";
import { attempt, UserError } from "@/lib/result";
import { can, type Role } from "../auth/permissions";
import { authorize } from "../auth/viewer";
import * as users from "./service";

const asRole = (value: FormDataEntryValue | null): Role => (value === "admin" ? "admin" : "limited");

export async function createUserAction(_prev: unknown, form: FormData) {
  return attempt(async () => {
    await authorize("users.manage");
    await users.createUser({
      name: String(form.get("name") ?? ""),
      email: String(form.get("email") ?? ""),
      role: asRole(form.get("role")),
      password: String(form.get("password") ?? ""),
      image: await imageFromForm(form, "users"),
    });
    revalidatePath("/users");
  });
}

export async function updateUserAction(id: string, changes: { role?: Role; active?: boolean }) {
  return attempt(async () => {
    const viewer = await authorize("users.manage");
    await users.updateUser(viewer, id, {
      role: changes.role === undefined ? undefined : asRole(changes.role),
      active: changes.active === undefined ? undefined : Boolean(changes.active),
    });
    revalidatePath("/users");
  });
}

export async function resetPasswordAction(id: string, password: string) {
  return attempt(async () => {
    await authorize("users.manage");
    await users.setPassword(id, password);
  });
}

export async function deleteUserAction(id: string) {
  return attempt(async () => {
    const viewer = await authorize("users.manage");
    await deleteImage(await users.deleteUser(viewer, id));
    revalidatePath("/users");
  });
}

/** Anyone signed in can change their own password. */
export async function changeMyPasswordAction(_prev: unknown, form: FormData) {
  return attempt(async () => {
    const viewer = await authorize();
    await users.setPassword(viewer.id, String(form.get("password") ?? ""));
    return "Password changed.";
  });
}

/** Anyone can change their own photo; admins can change anyone's. */
export async function setUserPhotoAction(_prev: unknown, form: FormData) {
  return attempt(async () => {
    const viewer = await authorize();
    const id = String(form.get("id") ?? "");
    if (id !== viewer.id && !can(viewer, "users.manage")) throw new UserError("Only an admin can do that.");
    const image = await imageFromForm(form, "users");
    if (image === undefined) return;
    const oldImage = await users.getUserImage(id);
    await users.setUserImage(id, image);
    await commitImage(oldImage, image);
    revalidatePath("/", "layout");
  });
}
