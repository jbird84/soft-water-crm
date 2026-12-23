import "server-only";
import { addDays, daysInMonth, formatDay, isoDate, weekday } from "@/lib/dates";
import { formatWindow } from "@/lib/jobs";
import { db, unwrap } from "@/lib/server/db";
import { listShipments } from "../customer-products/service";

/**
 * Everything dated in the business, in one list: installs, product shipments
 * (14 days before they should arrive) and customers' birthdays. To show a new
 * kind of thing on the calendar, add a kind and a loader below.
 */
export type CalendarKind = "install" | "ship" | "birthday";

export type CalendarEvent = {
  date: string; // YYYY-MM-DD
  kind: CalendarKind;
  title: string;
  detail: string;
  href: string;
};

export const CALENDAR_KINDS: Record<CalendarKind, { label: string; color: string }> = {
  install: { label: "Install", color: "#1f8a6a" },
  ship: { label: "Ship", color: "#4a7fe0" },
  birthday: { label: "Birthday", color: "#b9478a" },
};

const fullName = (c: { first_name: string; last_name: string }) => [c.first_name, c.last_name].filter(Boolean).join(" ") || "No name";

async function installs(from: string, to: string): Promise<CalendarEvent[]> {
  const rows = unwrap(
    await db()
      .from("leads")
      .select("id, title, install_date, install_time, status, contact:contacts(first_name, last_name), contractor:contractors!leads_contractor_id_fkey(name)")
      .neq("status", "follow_up")
      .gte("install_date", from)
      .lte("install_date", to),
  ) as unknown as {
    id: string;
    title: string;
    install_date: string;
    install_time: string | null;
    status: string;
    contact: { first_name: string; last_name: string };
    contractor: { name: string } | null;
  }[];
  return rows.map((r) => ({
    date: r.install_date,
    kind: "install",
    title: fullName(r.contact),
    detail: [formatWindow(r.install_time), r.title, r.contractor?.name ?? "No contractor yet", r.status === "completed" ? "Done" : null].filter(Boolean).join(" · "),
    href: `/leads/${r.id}`,
  }));
}

async function shipments(from: string, to: string): Promise<CalendarEvent[]> {
  return (await listShipments(from, to)).map((s) => ({
    date: s.shipDate,
    kind: "ship",
    title: s.contactName,
    detail: `${s.quantity} × ${s.productName} · arrives ${formatDay(s.arrival)}${s.shippedAt ? " · shipped" : ""}`,
    href: `/customers/${s.contactId}`,
  }));
}

/** Customers only (anyone with a scheduled or completed job). */
export async function birthdays(from: string, to: string): Promise<CalendarEvent[]> {
  const rows = unwrap(
    await db().from("contacts").select("id, first_name, last_name, birth_date").not("customer_since", "is", null).not("birth_date", "is", null),
  ) as { id: string; first_name: string; last_name: string; birth_date: string }[];

  const events: CalendarEvent[] = [];
  const years = new Set([Number(from.slice(0, 4)), Number(to.slice(0, 4))]);
  for (const r of rows) {
    const [born, month, day] = r.birth_date.split("-").map(Number);
    for (const year of years) {
      // Feb 29 birthdays land on Feb 28 in other years
      const date = isoDate(year, month, Math.min(day, daysInMonth(year, month)));
      if (date < from || date > to) continue;
      events.push({ date, kind: "birthday", title: fullName(r), detail: `Turns ${year - born}`, href: `/customers/${r.id}` });
    }
  }
  return events;
}

/** Events from from to to (inclusive), by day and then kind. */
export async function getCalendar(from: string, to: string): Promise<CalendarEvent[]> {
  const order = Object.keys(CALENDAR_KINDS);
  const all = (await Promise.all([installs(from, to), shipments(from, to), birthdays(from, to)])).flat();
  return all.sort((a, b) => a.date.localeCompare(b.date) || order.indexOf(a.kind) - order.indexOf(b.kind));
}

/** The 42-day (6-week) grid a month view shows, Sunday first. */
export function monthGrid(year: number, month: number): { from: string; to: string } {
  const first = isoDate(year, month, 1);
  const from = addDays(first, -weekday(first));
  return { from, to: addDays(from, 41) };
}
