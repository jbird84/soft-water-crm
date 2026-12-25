"use client";

import { useMemo, useState } from "react";
import { addMonths, formatDay, formatMonth, todayIn } from "@/lib/dates";
import { JOB_TYPES, type JobType } from "@/lib/jobs";

export type FinishedJob = { date: string; type: JobType | null };

const MILESTONES = [1, 5, 10, 25, 50, 75, 100, 150, 200, 250, 300, 400, 500, 750, 1000, 1500, 2000];

/**
 * How many jobs a contractor has finished: the contractor app's My Stats,
 * and the same breakdown on their page in the CRM. Counts only, never
 * customers. Lays out in one column, or two when there's room.
 */
export function JobStats({ finished, timeZone }: { finished: FinishedJob[]; timeZone: string }) {
  const today = todayIn(timeZone);
  const month = today.slice(0, 7);
  const year = today.slice(0, 4);

  const counts = {
    today: finished.filter((f) => f.date === today).length,
    month: finished.filter((f) => f.date.startsWith(month)).length,
    year: finished.filter((f) => f.date.startsWith(year)).length,
    all: finished.length,
  };

  // The last 12 months, oldest first
  const months = useMemo(() => {
    const list = Array.from({ length: 12 }, (_, i) => addMonths(`${month}-01`, i - 11).slice(0, 7));
    return list.map((m) => ({ month: m, count: finished.filter((f) => f.date.startsWith(m)).length }));
  }, [finished, month]);
  const peak = Math.max(1, ...months.map((m) => m.count));

  const best = useMemo(() => {
    const byMonth = new Map<string, number>();
    for (const f of finished) byMonth.set(f.date.slice(0, 7), (byMonth.get(f.date.slice(0, 7)) ?? 0) + 1);
    let top: { month: string; count: number } | null = null;
    for (const [m, count] of byMonth) if (!top || count > top.count) top = { month: m, count };
    return top;
  }, [finished]);

  const next = MILESTONES.find((m) => m > counts.all) ?? Math.ceil((counts.all + 1) / 500) * 500;
  const previous = [...MILESTONES].reverse().find((m) => m <= counts.all) ?? 0;
  const progress = (counts.all - previous) / Math.max(1, next - previous);

  return (
    <div className="@container">
      <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-4">
        <BigNumber label="Today" value={counts.today} from="#2a9d7c" to="#1f6f5a" />
        <BigNumber label="This month" value={counts.month} from="#4a85f0" to="#2f5fb8" />
        <BigNumber label="This year" value={counts.year} from="#8a6af5" to="#5b3fc4" />
        <BigNumber label="All time" value={counts.all} from="#f0a04a" to="#c46f1f" />
      </div>

      <div className="grid gap-x-4 @2xl:grid-cols-2">
        <Card>
          <div className="flex items-baseline justify-between">
            <h2 className="text-lg font-bold text-ink">Next goal: {next} jobs</h2>
            <span className="text-base font-semibold text-brand-strong">{next - counts.all} to go</span>
          </div>
          <div className="mt-3 h-4 overflow-hidden rounded-full bg-surface-muted">
            <div className="h-full rounded-full bg-gradient-to-r from-[#2a9d7c] to-[#74b3a0] transition-all" style={{ width: `${Math.max(4, Math.round(progress * 100))}%` }} />
          </div>
          {best && best.count > 1 && (
            <p className="mt-3 text-base text-muted">
              🏆 Best month: <span className="font-semibold text-ink">{formatMonth(best.month)}</span> with {best.count} jobs
            </p>
          )}
        </Card>

        <Card>
          <h2 className="mb-4 text-lg font-bold text-ink">Last 12 months</h2>
          <div className="flex h-40 items-end gap-1.5">
            {months.map((m) => (
              <div key={m.month} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                {m.count > 0 && <span className="text-xs font-semibold text-body">{m.count}</span>}
                <div
                  className={`w-full rounded-t-md ${m.month === month ? "bg-brand-strong" : "bg-brand"}`}
                  style={{ height: `${m.count ? Math.max(6, (m.count / peak) * 100) : 2}%`, opacity: m.count ? 1 : 0.35 }}
                />
              </div>
            ))}
          </div>
          <div className="mt-1 flex gap-1.5">
            {months.map((m) => (
              <span key={m.month} className="flex-1 text-center text-[10px] font-medium text-muted">
                {new Date(`${m.month}-15T12:00:00Z`).toLocaleDateString("en-US", { month: "narrow", timeZone: "UTC" })}
              </span>
            ))}
          </div>
        </Card>

        <Card>
          <h2 className="mb-3 text-lg font-bold text-ink">By job type</h2>
          <ul className="space-y-3">
            {(Object.keys(JOB_TYPES) as JobType[]).map((type) => {
              const n = finished.filter((f) => f.type === type).length;
              return (
                <li key={type}>
                  <div className="mb-1 flex justify-between text-base">
                    <span className="font-medium text-body">{JOB_TYPES[type].label}</span>
                    <span className="font-bold text-ink">{n}</span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-surface-muted">
                    <div className="h-full rounded-full" style={{ width: `${counts.all ? (n / counts.all) * 100 : 0}%`, background: JOB_TYPES[type].color }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>

        <Search finished={finished} today={today} />
      </div>
    </div>
  );
}

function Search({ finished, today }: { finished: FinishedJob[]; today: string }) {
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const [type, setType] = useState<JobType | "">("");
  const count = finished.filter((f) => f.date >= from && f.date <= to && (!type || f.type === type)).length;

  const field = "h-12 w-full rounded-xl border-2 border-border-strong bg-surface px-3 text-base text-ink focus:border-brand-strong focus:outline-none";
  return (
    <Card>
      <h2 className="mb-3 text-lg font-bold text-ink">🔎 Look up</h2>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-muted">From</span>
          <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className={field} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-muted">To</span>
          <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className={field} />
        </label>
      </div>
      <label className="mt-3 block">
        <span className="mb-1 block text-sm font-semibold text-muted">Job type</span>
        <select value={type} onChange={(e) => setType(e.target.value as JobType | "")} className={field}>
          <option value="">All jobs</option>
          {(Object.keys(JOB_TYPES) as JobType[]).map((t) => (
            <option key={t} value={t}>
              {JOB_TYPES[t].label}
            </option>
          ))}
        </select>
      </label>
      <div className="mt-4 rounded-2xl bg-brand-soft p-4 text-center">
        <p className="text-5xl font-bold text-brand-strong">{from && to ? count : "–"}</p>
        <p className="mt-1 text-base text-body">
          {type ? JOB_TYPES[type].label : "Total"} job{count === 1 ? "" : "s"}
          {from && to && ` · ${formatDay(from)} to ${formatDay(to)}`}
        </p>
      </div>
    </Card>
  );
}

function BigNumber({ label, value, from, to }: { label: string; value: number; from: string; to: string }) {
  return (
    <div className="rounded-3xl p-4 text-white shadow-sm" style={{ background: `linear-gradient(135deg, ${from}, ${to})` }}>
      <p className="text-sm font-semibold uppercase tracking-wide opacity-90">{label}</p>
      <p className="mt-1 text-5xl font-bold leading-none">{value}</p>
    </div>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return <section className="mt-4 rounded-3xl bg-surface p-5 shadow-sm">{children}</section>;
}
