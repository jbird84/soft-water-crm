"use client";

import { useEffect, useRef, useState } from "react";
import { imageUrl } from "@/lib/images";
import { Avatar, ProductThumb } from "./Avatar";

/** Longest side, in pixels, a photo is shrunk to before it's uploaded. */
const MAX_SIDE = 800;

/** Shrinks a photo in the browser so uploads stay small and fast. */
async function shrink(file: File): Promise<File> {
  if (file.type === "image/gif") return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.85));
  return blob ? new File([blob], "photo.webp", { type: "image/webp" }) : file;
}

/**
 * An optional photo in a form. Sends "image" (the new file) and
 * "removeImage" ("1" when taken off); the server reads them with
 * imageFromForm. With no photo, the generic picture shows.
 */
export function ImageInput({ path, name, kind }: { path?: string | null; name: string; kind: "person" | "product" }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(imageUrl(path));
  const [removed, setRemoved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => () => {
    if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview);
  }, [preview]);

  const pick = async (file: File | undefined) => {
    if (!file || !input.current) return;
    setBusy(true);
    try {
      const small = await shrink(file);
      const files = new DataTransfer();
      files.items.add(small);
      input.current.files = files.files;
      setPreview(URL.createObjectURL(small));
      setRemoved(false);
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    if (input.current) input.current.value = "";
    setPreview(null);
    setRemoved(true);
  };

  const shape = kind === "person" ? "rounded-full" : "rounded-lg";
  return (
    <div className="flex items-center gap-4">
      {preview ? (
        // eslint-disable-next-line @next/next/no-img-element -- local preview
        <img src={preview} alt="" className={`size-16 shrink-0 object-cover ${shape}`} />
      ) : kind === "person" ? (
        <Avatar name={name} size="lg" />
      ) : (
        <ProductThumb name={name} size="lg" />
      )}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <label className="cursor-pointer rounded-lg border border-border-strong px-3 py-1.5 font-semibold text-ink hover:bg-surface-muted">
          {busy ? "Preparing…" : preview ? "Change photo" : "Add photo"}
          <input
            ref={input}
            type="file"
            name="image"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="sr-only"
            onChange={(e) => pick(e.target.files?.[0])}
          />
        </label>
        {preview && (
          <button type="button" onClick={remove} className="font-medium text-muted hover:text-danger">
            Remove
          </button>
        )}
        <span className="w-full text-xs text-muted">Optional</span>
      </div>
      <input type="hidden" name="removeImage" value={removed ? "1" : ""} />
    </div>
  );
}
