import "server-only";
import { randomUUID } from "node:crypto";
import { UserError } from "@/lib/result";
import { db } from "./db";

const BUCKET = "images";
const MAX_BYTES = 5 * 1024 * 1024;
const EXTENSIONS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };

/** Stores an image under folder/ and returns its path. */
export async function uploadImage(file: File, folder: string): Promise<string> {
  const ext = EXTENSIONS[file.type];
  if (!ext) throw new UserError("Use a JPG, PNG, WebP or GIF image.");
  if (file.size > MAX_BYTES) throw new UserError("That image is too big. Use one under 5 MB.");

  const path = `${folder}/${randomUUID()}.${ext}`;
  const { error } = await db().storage.from(BUCKET).upload(path, file, { contentType: file.type, cacheControl: "31536000" });
  if (error) throw new Error(error.message);
  return path;
}

/** Best effort: a leftover file is harmless, so failures are only logged. */
export async function deleteImage(path: string | null | undefined) {
  if (!path) return;
  const { error } = await db().storage.from(BUCKET).remove([path]);
  if (error) console.error("Couldn't delete image", path, error.message);
}

/**
 * Reads an ImageInput's fields ("image" file, "removeImage" flag) from a form.
 * Returns the new path, null when the image was removed, or undefined when it
 * didn't change. Call commitImage after the record saves.
 */
export async function imageFromForm(form: FormData, folder: string): Promise<string | null | undefined> {
  if (form.get("removeImage") === "1") return null;
  const file = form.get("image");
  if (file instanceof File && file.size > 0) return uploadImage(file, folder);
  return undefined;
}

/** After saving: drops the old file when the image was replaced or removed. */
export async function commitImage(oldPath: string | null | undefined, next: string | null | undefined) {
  if (next !== undefined && oldPath && oldPath !== next) await deleteImage(oldPath);
}
