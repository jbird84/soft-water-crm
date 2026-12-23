import type { Metadata } from "next";
import Link from "next/link";
import { addDays, addMonths, formatDay, formatMonth, todayIn } from "@/lib/dates";
import { requireViewer } from "@/modules/auth/viewer";
import { CALENDAR_KINDS, getCalendar, monthGrid, type CalendarEvent } from "@/modules/calendar/service";
import { listToShip } from "@/modules/customer-products/service";
import { SHIP_DAYS_BEFORE_ARRIVAL } from "@/modules/customer-products/schedule";
import { getSettings } from "@/modules/settings/service";
import { buttonClass } from "@/ui/Button";
import { Card, CardHeader, PageHeader } from "@/ui/Page";
import { ShipButton } from "../../ShipButton";
import { OverviewTabs } from "../OverviewTabs";

export const metadata: Metadata = { title: "Calendar" };

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function CalendarPage({ searchParams }: PageProps<"/overview/calendar">) {
  const { month: raw } = await searchParams;
  await requireViewer();
  const { time_zone } = await getSettings();
  const today = todayIn(time_zone);
  const month = typeof raw === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) ? raw : today.slice(0, 7);
  const [year, monthNumber] = month.split("-").map(Number);

  const grid = monthGrid(year, monthNumber);
  const [events, shipNext] = await Promise.all([
    getCalendar(grid.from, grid.to),
    listToShip(today, addDays(today, SHIP_DAYS_BEFORE_ARRIVAL)),
  ]);
  const byDay = new Map<string, CalendarEvent[]>();
  for (const e of events) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);
  const days = Array.from({ length: 42 }, (_, i) => addDays(grid.from, i));
  const monthDays = days.filter((d) => d.startsWith(month) && byDay.has(d));
  const shift = (n: number) => addMonths(`${month}-01`, n).slice(0, 7);

  return (
    <>
      <PageHeader title="Overview" description="Installs, product shipments and customer birthdays." />
      <OverviewTabs current="/overview/calendar" />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href={`/overview/calendar?month=${shift(-1)}`} className={buttonClass("secondary", "sm")} aria-label="Previous month">
            ←
          </Link>
          <Link href={`/overview/calendar?month=${shift(1)}`} className={buttonClass("secondary", "sm")} aria-label="Next month">
            →
          </Link>
          <h2 className="ml-2 text-lg font-semibold text-ink">{formatMonth(month)}</h2>
          {month !== today.slice(0, 7) && (
            <Link href="/overview/calendar" className="ml-2 text-sm font-medium text-brand-strong hover:underline">
              Today
            </Link>
          )}
        </div>
        <ul className="flex flex-wrap gap-4 text-sm text-body">
          {Object.values(CALENDAR_KINDS).map((k) => (
            <li key={k.label} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full" style={{ background: k.color }} />
              {k.label}
            </li>
          ))}
        </ul>
      </div>

      {/* Month grid on wider screens */}
      <Card className="mb-6 hidden overflow-hidden md:block">
        <div className="grid grid-cols-7 border-b border-border bg-surface-muted">
          {WEEKDAYS.map((d) => (
            <div key={d} className="px-2 py-2 text-xs font-semibold uppercase tracking-wide text-muted">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((day, i) => {
            const inMonth = day.startsWith(month);
            return (
              <div
                key={day}
                className={`min-h-28 border-border p-1.5 ${i % 7 ? "border-l" : ""} ${i >= 7 ? "border-t" : ""} ${
                  inMonth ? "" : "bg-surface-muted/60"
                }`}
              >
                <p
                  className={`mb-1 flex size-6 items-center justify-center rounded-full text-xs font-semibold ${
                    day === today ? "bg-brand-strong text-white" : inMonth ? "text-ink" : "text-muted"
                  }`}
                >
                  {Number(day.slice(8))}
                </p>
                <ul className="space-y-1">
                  {byDay.get(day)?.map((e, j) => (
                    <li key={j}>
                      <EventChip event={e} />
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Agenda list on phones */}
      <Card className="mb-6 md:hidden">
        {monthDays.length === 0 ? (
          <p className="px-5 py-4 text-sm text-muted">Nothing this month.</p>
        ) : (
          <ul className="divide-y divide-border">
            {monthDays.map((day) => (
              <li key={day} className="px-4 py-3">
                <p className={`mb-2 text-sm font-semibold ${day === today ? "text-brand-strong" : "text-ink"}`}>
                  {formatDay(day)}
                  {day === today && " · Today"}
                </p>
                <ul className="space-y-1.5">
                  {byDay.get(day)?.map((e, j) => (
                    <li key={j}>
                      <EventChip event={e} showDetail />
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <CardHeader title={`Shipping in the next 2 weeks (${shipNext.length})`} />
        {shipNext.length === 0 ? (
          <p className="px-5 py-4 text-sm text-muted">Nothing to ship. Add products on a customer’s profile.</p>
        ) : (
          <ul className="divide-y divide-border">
            {shipNext.map((s) => (
              <li
                key={`${s.customerProductId}-${s.arrival}`}
                className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <Link href={`/customers/${s.contactId}`} className="font-medium text-ink hover:underline">
                    {s.quantity} × {s.productName} · {s.contactName}
                  </Link>
                  <p className="text-xs text-muted">
                    {[s.city, s.state].filter(Boolean).join(", ") || "No address yet"} · arrives {formatDay(s.arrival)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {!s.shippedAt && (
                    <span className={`text-sm font-semibold ${s.shipDate < today ? "text-danger" : s.shipDate === today ? "text-warning" : "text-body"}`}>
                      {s.shipDate < today ? `Overdue since ${formatDay(s.shipDate)}` : s.shipDate === today ? "Ship today" : `Ship ${formatDay(s.shipDate)}`}
                    </span>
                  )}
                  <ShipButton customerProductId={s.customerProductId} arrival={s.arrival} shipped={Boolean(s.shippedAt)} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

function EventChip({ event, showDetail = false }: { event: CalendarEvent; showDetail?: boolean }) {
  const kind = CALENDAR_KINDS[event.kind];
  return (
    <Link
      href={event.href}
      title={`${kind.label}: ${event.title} · ${event.detail}`}
      className="block rounded-md border-l-[3px] bg-surface-muted px-1.5 py-1 text-xs leading-tight hover:bg-border"
      style={{ borderLeftColor: kind.color }}
    >
      <span className="block truncate font-semibold text-ink">
        <span className="sr-only">{kind.label}: </span>
        {event.title}
      </span>
      <span className={`block text-muted ${showDetail ? "" : "truncate"}`}>{event.detail}</span>
    </Link>
  );
}
