import Link from "next/link";

const TABS = [
  { href: "/overview", label: "Stats" },
  { href: "/overview/today", label: "Today" },
  { href: "/overview/calendar", label: "Calendar" },
] as const;

/** Stats | Today | Calendar, under the Overview tab. */
export function OverviewTabs({ current }: { current: (typeof TABS)[number]["href"] }) {
  return (
    <nav className="mb-6 flex gap-6 border-b border-border" aria-label="Overview">
      {TABS.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.href === current ? "page" : undefined}
          className={`-mb-px border-b-2 pb-2 text-sm font-semibold ${
            tab.href === current ? "border-brand-strong text-ink" : "border-transparent text-muted hover:text-ink"
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
