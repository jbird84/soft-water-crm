"use server";

import { revalidatePath } from "next/cache";
import { attempt } from "@/lib/result";
import { authorize } from "../auth/viewer";
import { searchContacts } from "../contacts/service";
import { listProducts } from "../products/service";
import { listUsers } from "../users/service";
import * as tasks from "./service";

// Tasks show up on the Tasks tab, customer profiles and lead pages.
const refresh = () => revalidatePath("/", "layout");

/** Who a task can be for and which products it can mention; loaded when the form opens. */
export async function taskOptionsAction() {
  return attempt(async () => {
    await authorize();
    const [users, products] = await Promise.all([listUsers(), listProducts()]);
    return {
      users: users.filter((u) => u.active).map((u) => ({ id: u.id, name: u.name })),
      products: products.filter((p) => p.active).map((p) => ({ id: p.id, name: p.name })),
    };
  });
}

export async function searchContactsAction(search: string) {
  return attempt(async () => {
    await authorize();
    return searchContacts(search);
  });
}

export async function createTaskAction(input: tasks.TaskInput) {
  return attempt(async () => {
    const viewer = await authorize();
    await tasks.createTask(viewer, input);
    refresh();
  });
}

export async function rescheduleTaskAction(id: string, dueDate: string) {
  return attempt(async () => {
    await tasks.rescheduleTask(await authorize(), id, dueDate);
    refresh();
  });
}

export async function setTaskDoneAction(id: string, done: boolean) {
  return attempt(async () => {
    await tasks.setTaskDone(await authorize(), id, done);
    refresh();
  });
}

export async function deleteTaskAction(id: string) {
  return attempt(async () => {
    await tasks.deleteTask(await authorize(), id);
    refresh();
  });
}
