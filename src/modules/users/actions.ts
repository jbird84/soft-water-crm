"use server";

import { revalidatePath } from "next/cache";
import { attempt } from "@/lib/result";
import type { Role } from "../auth/permissions";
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
    await users.deleteUser(viewer, id);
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
