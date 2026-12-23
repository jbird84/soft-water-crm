import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { addDays, formatDay, formatLongDate, todayIn } from "@/lib/dates";
import { formatWindow } from "@/lib/jobs";
import { formatCents } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { requireViewer } from "@/modules/auth/viewer";
import { birthdays, CALENDAR_KINDS } from "@/modules/calendar/service";
import { listShipments, listToShip } from "@/modules/customer-products/service";
import { listInstalls } from "@/modules/leads/service";
import { getSettings } from "@/modules/settings/service";
import { buttonClass } from "@/ui/Button";
import { Badge, Card, CardHeader, PageHeader } from "@/ui/Page";
import { ShipButton } from "../../ShipButton";
import { OverviewTabs } from "../OverviewTabs";

export const metadata: Metadata = { title: "Today" };

/** How far ahead "Heads up" looks for installs with no contractor. */
const HEADS_UP_DAYS = 7;

type Place = { address: string | null; city: string | null; state: string | null; zip: string | null };

function formatPlace(p: Place) {
  const cityLine = [p.city, [p.state, p.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  return [p.address, cityLine].filter(Boolean).join(", ");
}

export default async function TodayPage({ searchParams }: PageProps<"/overview/today">) {
  const { day: raw } = await searchParams;
  const viewer = await requireViewer();
  const { time_zone } = await getSettings();
  const today = todayIn(time_zone);
  const day = typeof raw === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : today;

  const [installs, shipments, birthdayList, upcoming] = await Promise.all([
    listInstalls(viewer, day, day),
    // Today also carries anything earlier that was never marked shipped
    day === today ? listToShip(today, today) : listShipments(day, day),
    birthdays(day, day),
    listInstalls(viewer, addDays(today, 1), addDays(today, HEADS_UP_DAYS)),
  ]);
  const unassigned = upcoming.filter((l) => l.status === "open" && !l.contractor);
  const label = day === today ? "Today" : day === addDays(today, 1) ? "Tomorrow" : day === addDays(today, -1) ? "Yesterday" : null;

  return (
    <>
      <PageHeader title="Overview" description="What the day looks like: installs, what ships out, and birthdays." />
      <OverviewTabs current="/overview/today" />

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <Link href={`/overview/today?day=${addDays(day, -1)}`} className={buttonClass("secondary", "sm")} aria-label="Day before">
          ←
        </Link>
        <Link href={`/overview/today?day=${addDays(day, 1)}`} className={buttonClass("secondary", "sm")} aria-label="Day after">
          →
        </Link>
        <h2 className="ml-2 text-lg font-semibold text-ink">
          {label && `${label} · `}
          {formatLongDate(day)}
        </h2>
        {day !== today && (
          <Link href="/overview/today" className="ml-2 text-sm font-medium text-brand-strong hover:underline">
            Back to today
          </Link>
        )}
      </div>

      <div className="mb-6 grid grid-cols-3 gap-3 sm:gap-4">
        <Count label="Installs" value={installs.length} color={CALENDAR_KINDS.install.color} />
        <Count label="To ship" value={shipments.length} color={CALENDAR_KINDS.ship.color} />
        <Count label="Birthdays" value={birthdayList.length} color={CALENDAR_KINDS.birthday.color} />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Section title={`Installs (${installs.length})`} empty={installs.length === 0 && "No installs this day."}>
          {installs.map((lead) => {
            const place = formatPlace(lead.contact);
            return (
              <Row key={lead.id}>
                <div className="min-w-0">
                  <Link href={`/leads/${lead.id}`} className="font-semibold text-ink hover:underline">
                    {lead.contact.name}
                  </Link>
                  <p className="text-sm text-body">
                    {lead.installTime && <span className="font-semibold">{formatWindow(lead.installTime)} · </span>}
                    {lead.title}
                  </p>
                  <p className="mt-1 text-sm text-muted">
                    <a href={`tel:${lead.contact.phone}`} className="text-brand-strong hover:underline">
                      {formatPhone(lead.contact.phone)}
                    </a>
                    {place && (
                      <>
                        {" · "}
                        <a
                          href={`https://maps.google.com/?q=${encodeURIComponent(place)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="hover:underline"
                        >
                          {place}
                        </a>
                      </>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  {lead.money.dueCents > 0 && (
                    <span className="text-sm font-semibold text-warning">{formatCents(lead.money.dueCents)} due</span>
                  )}
                  {lead.status === "completed" ? (
                    <Badge color="#3f7f6c">Done</Badge>
                  ) : lead.endedAt ? (
                    <Badge color="#3f7f6c">Job ended</Badge>
                  ) : (
                    lead.arrivedAt && <Badge color="#d9822b">On site</Badge>
                  )}
                  <Badge color={lead.contractor ? CALENDAR_KINDS.install.color : "#b42318"}>
                    {lead.contractor?.name ?? "No contractor"}
                  </Badge>
                </div>
              </Row>
            );
          })}
        </Section>

        <Section
          title={`Ship out (${shipments.length})`}
          empty={shipments.length === 0 && "Nothing ships this day."}
          footer="Each shipment goes out 2 weeks before it should arrive. Collect payment before it ships."
        >
          {shipments.map((s) => {
            const place = formatPlace(s);
            return (
              <Row key={`${s.customerProductId}-${s.arrival}`}>
                <div className="min-w-0">
                  <p className="font-semibold text-ink">
                    {s.quantity} × {s.productName}
                  </p>
                  <Link href={`/customers/${s.contactId}`} className="text-sm text-body hover:underline">
                    {s.contactName}
                  </Link>
                  <p className="mt-1 text-sm text-muted">{place || "No address on file. Add it on their profile."}</p>
                </div>
                <div className="flex flex-col gap-1 sm:items-end">
                  {s.shipDate < day && !s.shippedAt && (
                    <span className="text-sm font-semibold text-danger">Overdue since {formatDay(s.shipDate)}</span>
                  )}
                  <span className="text-sm text-muted">Arrives {formatDay(s.arrival)}</span>
                  <ShipButton customerProductId={s.customerProductId} arrival={s.arrival} shipped={Boolean(s.shippedAt)} />
                </div>
              </Row>
            );
          })}
        </Section>

        <Section title={`Birthdays (${birthdayList.length})`} empty={birthdayList.length === 0 && "No customer birthdays this day."}>
          {birthdayList.map((b) => (
            <Row key={b.href}>
              <Link href={b.href} className="font-semibold text-ink hover:underline">
                {b.title}
              </Link>
              <p className="text-sm text-muted">{b.detail}</p>
            </Row>
          ))}
        </Section>

        {unassigned.length > 0 && (
          <Section title="Heads up: installs with no contractor yet">
            {unassigned.map((lead) => (
              <Row key={lead.id}>
                <div className="min-w-0">
                  <Link href={`/leads/${lead.id}`} className="font-semibold text-ink hover:underline">
                    {lead.contact.name}
                  </Link>
                  <p className="text-sm text-body">{lead.title}</p>
                </div>
                <p className="text-sm font-semibold text-danger sm:text-right">
                  {lead.installDate && formatDay(lead.installDate)}
                </p>
              </Row>
            ))}
          </Section>
        )}
      </div>
    </>
  );
}

function Count({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <Card className="px-4 py-3 sm:px-5 sm:py-4">
      <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted">
        <span className="size-2.5 shrink-0 rounded-full" style={{ background: color }} />
        {label}
      </p>
      <p className="mt-1 text-3xl font-semibold text-ink">{value}</p>
    </Card>
  );
}

function Section({ title, empty, footer, children }: { title: string; empty?: string | false; footer?: string; children: ReactNode }) {
  return (
    <Card className="self-start">
      <CardHeader title={title} />
      {empty ? <p className="px-5 py-4 text-sm text-muted">{empty}</p> : <ul className="divide-y divide-border">{children}</ul>}
      {footer && !empty && <p className="border-t border-border px-5 py-3 text-xs text-muted">{footer}</p>}
    </Card>
  );
}

function Row({ children }: { children: ReactNode }) {
  return <li className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-start sm:justify-between">{children}</li>;
}
