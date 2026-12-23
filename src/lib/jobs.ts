/** What a job is and when it happens. Safe to use in the browser. */

export type JobType = "softener" | "ro" | "softener_ro" | "maintenance";

export const JOB_TYPES: Record<JobType, { label: string; color: string }> = {
  softener: { label: "Water Softener", color: "#1f8a6a" },
  ro: { label: "Reverse Osmosis", color: "#4a7fe0" },
  softener_ro: { label: "Water Softener + RO", color: "#7a5af0" },
  maintenance: { label: "Maintenance", color: "#d9822b" },
};

export const isJobType = (value: unknown): value is JobType => typeof value === "string" && value in JOB_TYPES;

/** Reads the job type from a title like "Water Softener + Reverse Osmosis". */
export function jobTypeFromTitle(title: string): JobType | null {
  const t = title.toLowerCase();
  const ro = t.includes("reverse osmosis") || /\bro\b/.test(t);
  const softener = t.includes("softener");
  if (softener && ro) return "softener_ro";
  if (ro) return "ro";
  if (softener) return "softener";
  if (t.includes("maintenance")) return "maintenance";
  return null;
}

/** Each install gets a window this many hours long, starting at install_time. */
export const INSTALL_WINDOW_HOURS = 4;

/** "9 AM" or "9:30 AM" from "09:00" / "09:30:00". */
export function formatClock(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const hour = h % 12 || 12;
  const suffix = h < 12 ? "AM" : "PM";
  return m ? `${hour}:${String(m).padStart(2, "0")} ${suffix}` : `${hour} ${suffix}`;
}

/** "9 AM – 1 PM" for a window starting at time (HH:MM). */
export function formatWindow(time: string | null): string | null {
  if (!time) return null;
  const [h, m] = time.split(":").map(Number);
  const end = `${(h + INSTALL_WINDOW_HOURS) % 24}:${String(m).padStart(2, "0")}`;
  return `${formatClock(time)} – ${formatClock(end)}`;
}

/** "HH:MM" from a stored time ("09:00:00"), for a time input. */
export const timeInputValue = (time: string | null) => (time ? time.slice(0, 5) : "");
