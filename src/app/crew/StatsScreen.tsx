"use client";

import { JobStats, type FinishedJob } from "@/ui/JobStats";

/** My Stats: how many jobs they've finished. */
export function StatsScreen({ finished, timeZone }: { finished: FinishedJob[]; timeZone: string }) {
  return (
    <div className="px-4" style={{ paddingTop: "max(1.25rem, env(safe-area-inset-top))" }}>
      <h1 className="mb-1 text-3xl font-bold text-ink">My Stats</h1>
      <p className="mb-5 text-base text-muted">Jobs you&apos;ve finished</p>
      <JobStats finished={finished} timeZone={timeZone} />
    </div>
  );
}
