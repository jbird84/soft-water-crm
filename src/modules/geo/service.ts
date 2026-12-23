import "server-only";
import { UserError } from "@/lib/result";
import { db } from "@/lib/server/db";
import { isZip } from "@/lib/validate";

/** A US ZIP code's city, state and map point. */
export type ZipPlace = { zip: string; city: string; state: string; latitude: number; longitude: number };

type LookupResponse = {
  places?: { "place name": string; "state abbreviation": string; latitude: string; longitude: string }[];
};

/**
 * Looks up a 5-digit ZIP. Saved in zip_codes after the first lookup, so each
 * ZIP only goes out to the lookup service (zippopotam.us) once. Null when the
 * ZIP doesn't exist or the service can't be reached.
 */
export async function lookupZip(zip: string): Promise<ZipPlace | null> {
  const clean = zip.trim().slice(0, 5);
  if (!/^\d{5}$/.test(clean)) return null;

  const { data: saved } = await db().from("zip_codes").select("*").eq("zip", clean).maybeSingle();
  if (saved) return saved as ZipPlace;

  try {
    const res = await fetch(`https://api.zippopotam.us/us/${clean}`, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const place = ((await res.json()) as LookupResponse).places?.[0];
    if (!place) return null;
    const found: ZipPlace = {
      zip: clean,
      city: place["place name"],
      state: place["state abbreviation"],
      latitude: Number(place.latitude),
      longitude: Number(place.longitude),
    };
    await db().from("zip_codes").upsert(found);
    return found;
  } catch (err) {
    console.error("ZIP lookup failed", clean, err);
    return null;
  }
}

/** A typed-in ZIP: blank is fine, anything else must be a real US ZIP. */
export async function checkZip(zip: string | null | undefined): Promise<string | null> {
  const clean = (zip ?? "").trim();
  if (!clean) return null;
  if (!isZip(clean)) throw new UserError("Enter a 5-digit ZIP code.");
  if (!(await lookupZip(clean))) throw new UserError("We couldn't find that ZIP code. Check it and try again.");
  return clean;
}

type Point = { latitude: number; longitude: number };

/** Straight-line miles between two points. */
export function milesBetween(a: Point, b: Point): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}
