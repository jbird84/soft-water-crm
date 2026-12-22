import "server-only";
import { db, unwrap } from "@/lib/server/db";
import { DEFAULT_TIME_ZONE } from "@/lib/dates";

/**
 * Business settings, stored one key per row. To add a setting, add it to
 * Settings with its default; nothing else needs to change for it to load.
 */
export type Settings = {
  business_name: string;
  time_zone: string;
};

const DEFAULTS: Settings = {
  business_name: "Soft Water Pros",
  time_zone: DEFAULT_TIME_ZONE,
};

export async function getSettings(): Promise<Settings> {
  const rows = unwrap(await db().from("settings").select("key, value")) as { key: string; value: unknown }[];
  const stored = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return { ...DEFAULTS, ...stored } as Settings;
}

export async function saveSettings(changes: Partial<Settings>) {
  const rows = Object.entries(changes).map(([key, value]) => ({ key, value, updated_at: new Date().toISOString() }));
  if (rows.length) unwrap(await db().from("settings").upsert(rows));
}

export function isValidTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
