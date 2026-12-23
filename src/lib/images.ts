/** Public URL of an image in the CRM's storage bucket. Safe in the browser. */
export function imageUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
  return `${base}/storage/v1/object/public/images/${path}`;
}
