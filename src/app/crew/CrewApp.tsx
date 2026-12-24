"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { todayIn } from "@/lib/dates";
import { useChanges } from "@/lib/useChanges";
import type { CrewData, CrewJob } from "@/modules/crew/service";
import { JobDetail, JobList } from "./JobsScreen";
import { addOp, listOps, removeOp, sendOp, type Op } from "./outbox";
import { SettingsScreen } from "./SettingsScreen";
import { StatsScreen } from "./StatsScreen";

export type AppData = CrewData & { pushKey: string | null };

/** A job with everything still waiting in the outbox already applied. */
export type LiveJob = CrewJob & {
  pendingPhotos: { id: string; kind: "start" | "end"; url: string }[];
  pendingNotes: { id: string; body: string; writtenAt: string }[];
  startPhotos: number;
  endPhotos: number;
};

type Tab = "jobs" | "stats" | "settings";

const CACHE_KEY = "crew:data";

function readCache(): AppData | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as AppData) : null;
  } catch {
    return null;
  }
}

function writeCache(data: AppData) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(data));
  } catch {
    // Storage full or blocked: the app still works, just not offline.
  }
}

export function CrewApp() {
  const [data, setData] = useState<AppData | null>(null);
  const [ops, setOps] = useState<Op[]>([]);
  const [tab, setTab] = useState<Tab>("jobs");
  const [openJobId, setOpenJobId] = useState<string | null>(null);
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [cheer, setCheer] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const flushing = useRef(false);

  const signOutHere = useCallback(() => {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload: a fresh sign-in
    window.location.href = "/login";
  }, []);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/crew/data", { cache: "no-store", credentials: "same-origin" });
      if (res.status === 401) return signOutHere();
      if (!res.ok) throw new Error(String(res.status));
      const fresh = (await res.json()) as AppData;
      setData(fresh);
      writeCache(fresh);
      setLoadError(false);
    } catch {
      setLoadError(true); // offline: keep showing what's saved
    }
  }, [signOutHere]);

  /** Sends the outbox in order; stops at the first thing that needs signal. */
  const flush = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    setSyncing(true);
    let sent = 0;
    try {
      for (const op of await listOps()) {
        const result = await sendOp(op);
        if (result.ok) {
          await removeOp(op.id);
          sent++;
          continue;
        }
        if ("signedOut" in result) return signOutHere();
        if (result.retry) break;
        // The office changed the job, or the item is bad: tell them and move on.
        await removeOp(op.id);
        sent++;
        setProblems((p) => [...p, result.error]);
      }
    } catch {
      // IndexedDB hiccup: try again on the next round.
    } finally {
      if (sent) await refresh();
      setOps(await listOps().catch(() => []));
      flushing.current = false;
      setSyncing(false);
    }
  }, [refresh, signOutHere]);

  // Start: saved data first (works with no signal), then the latest.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- loading saved data once on start */
    setData(readCache());
    setOnline(navigator.onLine);
    const job = new URLSearchParams(window.location.search).get("job");
    if (job) setOpenJobId(job);
    /* eslint-enable react-hooks/set-state-in-effect */
    listOps()
      .then(setOps)
      .catch(() => {});
    refresh().then(flush);
  }, [refresh, flush]);

  // Keep the app on the phone for no-signal days, and for notifications.
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => {
        const files = performance
          .getEntriesByType("resource")
          .map((e) => e.name)
          .filter((u) => new URL(u).pathname.startsWith("/_next/static/"));
        reg.active?.postMessage({ cacheUrls: ["/", ...files] });
      })
      .catch(() => {});
  }, []);

  // Try again when signal comes back, when the app is reopened, and every so often.
  useEffect(() => {
    const goOnline = () => {
      setOnline(true);
      refresh().then(flush);
    };
    const goOffline = () => setOnline(false);
    const visible = () => document.visibilityState === "visible" && refresh().then(flush);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    document.addEventListener("visibilitychange", visible);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") flush();
    }, 20_000);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
      document.removeEventListener("visibilitychange", visible);
      clearInterval(timer);
    };
  }, [refresh, flush]);

  // The office changed something (a new job, a new time): show it.
  useChanges(refresh, 15_000);

  // A notification tapped, or one arriving, while the app is open
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const url = (e.data as { open?: string })?.open;
      const job = url && new URL(url, window.location.origin).searchParams.get("job");
      if (job) {
        setTab("jobs");
        setOpenJobId(job);
      }
      refresh();
    };
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () => navigator.serviceWorker?.removeEventListener("message", onMessage);
  }, [refresh]);

  const queue = useCallback(
    async (op: Parameters<typeof addOp>[0]) => {
      const saved = await addOp(op);
      setOps((list) => [...list, saved]);
      flush();
    },
    [flush],
  );

  const finishJob = useCallback(
    (leadId: string) => {
      setOpenJobId(null);
      setCheer(true);
      window.scrollTo(0, 0);
      return queue({ leadId, type: "end" });
    },
    [queue],
  );

  // Photo previews for items still on the phone
  const previews = useMemo(() => new Map(ops.filter((o) => o.photo).map((o) => [o.id, URL.createObjectURL(o.photo!)])), [ops]);
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);

  // A job ended on the phone is gone from the list right away; only its
  // waiting photos and notes stay, until they upload.
  const jobs: LiveJob[] = useMemo(
    () =>
      (data?.jobs ?? [])
        .filter((job) => !ops.some((o) => o.leadId === job.id && o.type === "end"))
        .map((job) => {
          const mine = ops.filter((o) => o.leadId === job.id);
          const photos = mine.filter((o) => o.type === "photo");
          const arrived = mine.find((o) => o.type === "arrived");
          return {
            ...job,
            arrivedAt: job.arrivedAt ?? arrived?.at ?? null,
            pendingPhotos: photos.map((o) => ({ id: o.id, kind: o.kind!, url: previews.get(o.id) ?? "" })),
            pendingNotes: mine.filter((o) => o.type === "note").map((o) => ({ id: o.id, body: o.body ?? "", writtenAt: o.at })),
            startPhotos: job.photos.start + photos.filter((o) => o.kind === "start").length,
            endPhotos: job.photos.end + photos.filter((o) => o.kind === "end").length,
          };
        }),
    [data, ops, previews],
  );

  if (!data) {
    return (
      <Shell>
        <div className="flex min-h-[70vh] flex-col items-center justify-center gap-4 px-6 text-center">
          {loadError ? (
            <>
              <p className="text-lg font-semibold text-ink">No signal</p>
              <p className="text-base text-muted">Open the app again when you have service. After that, your jobs are saved on the phone.</p>
              <button onClick={refresh} className="rounded-2xl bg-brand-strong px-6 py-3 text-lg font-semibold text-white">
                Try again
              </button>
            </>
          ) : (
            <div className="size-10 animate-spin rounded-full border-4 border-brand-soft border-t-brand-strong" aria-label="Loading" />
          )}
        </div>
      </Shell>
    );
  }

  const openJob = openJobId ? jobs.find((j) => j.id === openJobId) : undefined;
  const pendingCount = ops.length;
  // Jobs ended on the phone count in My Stats right away, before they upload.
  const finished = [
    ...data.finished,
    ...ops
      .filter((o) => o.type === "end")
      .map((o) => ({ date: todayIn(data.timeZone, new Date(o.at)), type: data.jobs.find((j) => j.id === o.leadId)?.jobType ?? null })),
  ];

  return (
    <Shell>
      <StatusBar online={online} pending={pendingCount} syncing={syncing} onRetry={flush} />
      {problems.length > 0 && (
        <div className="mx-4 mt-3 rounded-2xl bg-danger-soft p-4 text-base text-danger">
          {problems.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
          <button onClick={() => setProblems([])} className="mt-2 font-semibold underline">
            OK
          </button>
        </div>
      )}

      <main className="flex-1 pb-28">
        {tab === "jobs" &&
          (openJob ? (
            <JobDetail job={openJob} timeZone={data.timeZone} onBack={() => setOpenJobId(null)} queue={queue} onFinish={finishJob} />
          ) : (
            <JobList jobs={jobs} data={data} onOpen={setOpenJobId} cheer={cheer} onCheerDone={() => setCheer(false)} />
          ))}
        {tab === "stats" && <StatsScreen finished={finished} timeZone={data.timeZone} />}
        {tab === "settings" && <SettingsScreen data={data} pending={pendingCount} />}
      </main>

      <TabBar
        tab={tab}
        onChange={(t) => {
          setTab(t);
          if (t === "jobs") setOpenJobId(null);
          window.scrollTo(0, 0);
        }}
      />
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex min-h-dvh max-w-xl flex-col bg-background text-ink">{children}</div>;
}

function StatusBar({ online, pending, syncing, onRetry }: { online: boolean; pending: number; syncing: boolean; onRetry: () => void }) {
  if (online && pending === 0) return null;
  return (
    <div className={`sticky top-0 z-20 px-4 py-3 text-base ${online ? "bg-warning-soft text-warning" : "bg-ink text-white"}`} style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}>
      {!online && <p className="font-semibold">No signal. Keep working: everything is saved on your phone.</p>}
      {pending > 0 && (
        <p className="flex items-center justify-between gap-3">
          <span>
            {pending} item{pending === 1 ? "" : "s"} waiting to upload{online && !syncing ? "." : online ? "…" : " when you have signal."}
          </span>
          {online && !syncing && (
            <button onClick={onRetry} className="shrink-0 font-semibold underline">
              Send now
            </button>
          )}
        </p>
      )}
      {pending > 0 && <p className="mt-1 text-sm opacity-80">Don&apos;t delete the app until this is gone.</p>}
    </div>
  );
}

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  {
    id: "jobs",
    label: "Jobs",
    icon: (
      <path d="M4 7h16v12H4zM9 7V5h6v2M4 12h16" />
    ),
  },
  {
    id: "stats",
    label: "My Stats",
    icon: <path d="M5 20V11M12 20V5M19 20v-6" />,
  },
  {
    id: "settings",
    label: "Settings",
    icon: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" />
      </>
    ),
  },
];

function TabBar({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 backdrop-blur"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="mx-auto grid max-w-xl grid-cols-3">
        {TABS.map((t) => {
          const active = t.id === tab;
          return (
            <button
              key={t.id}
              onClick={() => onChange(t.id)}
              className={`flex flex-col items-center gap-1 py-3 text-sm font-semibold ${active ? "text-brand-strong" : "text-muted"}`}
              aria-current={active ? "page" : undefined}
            >
              <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {t.icon}
              </svg>
              {t.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
