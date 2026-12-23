import type { Metadata } from "next";
import Link from "next/link";
import type { Period } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { requireViewer } from "@/modules/auth/viewer";
import { PAYMENT_KIND_LABELS, type PaymentKind } from "@/modules/payments/service";
import { getStats } from "@/modules/stats/service";
import { Donut } from "@/ui/Donut";
import { Card, CardHeader, PageHeader } from "@/ui/Page";
import { OverviewTabs } from "./OverviewTabs";

export const metadata: Metadata = { title: "Overview" };

const PERIODS: { value: Period; label: string }[] = [
  { value: "day", label: "Today" },
  { value: "month", label: "This month" },
  { value: "year", label: "This year" },
  { value: "all", label: "All time" },
];

// Validated together (light surface): distinct for color-blind readers too.
const COLORS = { teal: "#1f8a6a", amber: "#d08a1c", blue: "#4a7fe0", plum: "#b9478a", gray: "#8a979b" };
const KIND_COLORS: Record<PaymentKind, string> = {
  deposit: COLORS.teal,
  full: COLORS.amber,
  balance: COLORS.blue,
  product: COLORS.plum,
  other: COLORS.gray,
};

export default async function OverviewPage({ searchParams }: PageProps<"/overview">) {
  const { period: raw } = await searchParams;
  const period = PERIODS.find((p) => p.value === raw)?.value ?? "month";
  const viewer = await requireViewer();
  const stats = await getStats(viewer, period);

  const closed = stats.completed + stats.lost;
  const winRate = closed ? Math.round((stats.completed / closed) * 100) : null;
  const jobs = stats.completed + stats.lost + stats.stillOpen;

  return (
    <>
      <PageHeader title="Overview" description="How jobs and money are going." />
      <OverviewTabs current="/overview" />

      <nav className="mb-6 inline-flex rounded-lg border border-border bg-surface p-1" aria-label="Time range">
        {PERIODS.map((p) => (
          <Link
            key={p.value}
            href={`/overview?period=${p.value}`}
            aria-current={p.value === period ? "page" : undefined}
            className={`rounded-md px-3 py-1.5 text-sm font-medium ${
              p.value === period ? "bg-brand-strong text-white" : "text-body hover:bg-surface-muted"
            }`}
          >
            {p.label}
          </Link>
        ))}
      </nav>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="Jobs completed" value={String(stats.completed)} />
        <Tile label="Lost to Follow-ups" value={String(stats.lost)} />
        <Tile label="Close rate" value={winRate === null ? "—" : `${winRate}%`} hint="Completed out of completed + lost" />
        {stats.money && <Tile label="Money in" value={formatCents(stats.money.totalCents)} />}
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Jobs" />
          <div className="p-5">
            <Donut
              centerLabel="jobs"
              centerValue={String(jobs)}
              slices={[
                { label: "Completed", value: stats.completed, color: COLORS.teal, display: String(stats.completed) },
                { label: "Lost (Follow-ups)", value: stats.lost, color: COLORS.amber, display: String(stats.lost) },
                { label: "Still on the board", value: stats.stillOpen, color: COLORS.blue, display: String(stats.stillOpen) },
              ]}
            />
            <p className="mt-4 text-xs text-muted">
              Completed and lost count by the day they were closed. “Still on the board” counts leads that came in during
              this time and are still open.
            </p>
          </div>
        </Card>

        {stats.money && (
          <Card>
            <CardHeader title="Money in" />
            <div className="p-5">
              <Donut
                centerLabel="collected"
                centerValue={formatCents(stats.money.totalCents)}
                slices={(Object.keys(KIND_COLORS) as PaymentKind[]).map((kind) => {
                  const cents = stats.money?.byKind[kind] ?? 0;
                  return { label: PAYMENT_KIND_LABELS[kind], value: cents, color: KIND_COLORS[kind], display: formatCents(cents) };
                })}
              />
            </div>
          </Card>
        )}
      </div>
    </>
  );
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card className="px-5 py-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 text-3xl font-semibold text-ink">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </Card>
  );
}
