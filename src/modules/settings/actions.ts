"use server";

import { revalidatePath } from "next/cache";
import { attempt, UserError } from "@/lib/result";
import { authorize } from "../auth/viewer";
import * as pipeline from "../pipeline/service";
import { isValidTimeZone, saveSettings } from "./service";

export async function saveBusinessSettingsAction(_prev: unknown, form: FormData) {
  return attempt(async () => {
    await authorize("settings.manage");
    const businessName = String(form.get("business_name") ?? "").trim();
    const timeZone = String(form.get("time_zone") ?? "").trim();
    if (!businessName) throw new UserError("Enter the business name.");
    if (!isValidTimeZone(timeZone)) throw new UserError("That time zone isn't valid.");
    await saveSettings({ business_name: businessName, time_zone: timeZone });
    revalidatePath("/", "layout");
    return "Saved.";
  });
}

export async function addStageAction(name: string, color: string) {
  return attempt(async () => {
    await authorize("settings.manage");
    await pipeline.addStage(name, color);
    revalidatePath("/", "layout");
  });
}

export async function updateStageAction(id: string, changes: { name?: string; color?: string }) {
  return attempt(async () => {
    await authorize("settings.manage");
    await pipeline.updateStage(id, changes);
    revalidatePath("/", "layout");
  });
}

export async function reorderStagesAction(ids: string[]) {
  return attempt(async () => {
    await authorize("settings.manage");
    await pipeline.reorderStages(ids);
    revalidatePath("/", "layout");
  });
}

export async function deleteStageAction(id: string) {
  return attempt(async () => {
    await authorize("settings.manage");
    await pipeline.deleteStage(id);
    revalidatePath("/", "layout");
  });
}
