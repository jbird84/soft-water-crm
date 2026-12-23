"use client";

import { useRef, useState } from "react";
import { addDays, formatDay, formatLongDate, todayIn } from "@/lib/dates";
import { formatWindow, JOB_TYPES } from "@/lib/jobs";
import { formatPhone } from "@/lib/phone";
import type { AppData, LiveJob } from "./CrewApp";
import type { addOp } from "./outbox";
import { shrinkPhoto } from "./photo";

type Queue = (op: Parameters<typeof addOp>[0]) => Promise<void>;

const jobLabel = (job: LiveJob) => (job.jobType ? JOB_TYPES[job.jobType].label : job.title);
const jobColor = (job: LiveJob) => (job.jobType ? JOB_TYPES[job.jobType].color : "#3f7f6c");

const fullAddress = (job: LiveJob) =>
  [job.address, [job.city, [job.state, job.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ")].filter(Boolean).join(", ");

function timeOf(iso: string, timeZone: string) {
  return new Date(iso).toLocaleTimeString("en-US", { timeZone, hour: "numeric", minute: "2-digit" });
}

// ─── The list ───────────────────────────────────────────────────────────────

export function JobList({ jobs, data, onOpen }: { jobs: LiveJob[]; data: AppData; onOpen: (id: string) => void }) {
  const today = todayIn(data.timeZone);
  const first = data.me.name.split(" ")[0];
  const active = jobs.filter((j) => !j.endedAt);
  const groups = [
    { title: "Today", jobs: active.filter((j) => j.installDate <= today) },
    { title: "Tomorrow", jobs: active.filter((j) => j.installDate === addDays(today, 1)) },
    { title: "Coming up", jobs: active.filter((j) => j.installDate > addDays(today, 1)) },
    { title: "Finished", jobs: jobs.filter((j) => j.endedAt).reverse() },
  ];

  return (
    <div className="px-4" style={{ paddingTop: "max(1.25rem, env(safe-area-inset-top))" }}>
      <header className="mb-5">
        <p className="text-base text-muted">{formatLongDate(today)}</p>
        <h1 className="text-3xl font-bold text-ink">Hi {first}</h1>
      </header>

      {active.length === 0 && (
        <div className="mb-6 rounded-3xl bg-surface p-6 text-center shadow-sm">
          <p className="text-4xl" aria-hidden="true">
            🧰
          </p>
          <p className="mt-2 text-lg font-semibold text-ink">No jobs right now</p>
          <p className="mt-1 text-base text-muted">You&apos;ll get a notification when you&apos;re given one.</p>
        </div>
      )}

      {groups.map(
        (g) =>
          g.jobs.length > 0 && (
            <section key={g.title} className="mb-6">
              <h2 className="mb-2 text-sm font-bold uppercase tracking-wider text-muted">{g.title}</h2>
              <ul className="space-y-3">
                {g.jobs.map((job) => (
                  <li key={job.id}>
                    <JobCard job={job} today={today} onOpen={() => onOpen(job.id)} />
                  </li>
                ))}
              </ul>
            </section>
          ),
      )}
    </div>
  );
}

function JobCard({ job, today, onOpen }: { job: LiveJob; today: string; onOpen: () => void }) {
  const status = job.endedAt
    ? { label: "Done", className: "bg-brand-soft text-brand-strong" }
    : job.arrivedAt
      ? { label: "On site", className: "bg-warning-soft text-warning" }
      : job.installDate < today
        ? { label: "Past date", className: "bg-danger-soft text-danger" }
        : null;

  return (
    <button onClick={onOpen} className="flex w-full items-stretch overflow-hidden rounded-3xl bg-surface text-left shadow-sm active:scale-[0.99]">
      <span className="w-2 shrink-0" style={{ background: jobColor(job) }} />
      <span className="flex-1 p-4">
        <span className="flex items-start justify-between gap-2">
          <span className="text-lg font-bold text-ink">{job.customerName}</span>
          {status && <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold ${status.className}`}>{status.label}</span>}
        </span>
        <span className="mt-1 block text-base font-semibold text-body">
          {job.installDate === today ? "Today" : formatDay(job.installDate)}
          {job.installTime && ` · ${formatWindow(job.installTime)}`}
        </span>
        <span className="mt-1 block text-base text-muted">
          {jobLabel(job)}
          {job.city && ` · ${job.city}`}
        </span>
      </span>
      <span className="flex items-center pr-4 text-2xl text-muted" aria-hidden="true">
        ›
      </span>
    </button>
  );
}

// ─── One job ────────────────────────────────────────────────────────────────

export function JobDetail({ job, timeZone, onBack, queue }: { job: LiveJob; timeZone: string; onBack: () => void; queue: Queue }) {
  const [confirmEnd, setConfirmEnd] = useState(false);
  const address = fullAddress(job);
  const done = Boolean(job.endedAt);
  const arrived = Boolean(job.arrivedAt);
  const canEnd = arrived && job.startPhotos > 0 && job.endPhotos > 0;

  return (
    <div className="pb-6">
      <div className="sticky top-0 z-10 bg-background/95 px-2 pb-2 backdrop-blur" style={{ paddingTop: "max(0.5rem, env(safe-area-inset-top))" }}>
        <button onClick={onBack} className="flex items-center gap-1 rounded-xl px-2 py-2 text-lg font-semibold text-brand-strong">
          <span aria-hidden="true">‹</span> All jobs
        </button>
      </div>

      <div className="px-4">
        <div className="rounded-3xl bg-surface p-5 shadow-sm">
          <span
            className="inline-block rounded-full px-3 py-1 text-sm font-bold text-white"
            style={{ background: jobColor(job) }}
          >
            {jobLabel(job)}
          </span>
          {job.wellWater && <span className="ml-2 inline-block rounded-full bg-[#e6eefc] px-3 py-1 text-sm font-bold text-[#2f5fb8]">Well water</span>}
          <h1 className="mt-3 text-3xl font-bold text-ink">{job.customerName}</h1>
          <p className="mt-2 text-lg font-semibold text-body">{formatLongDate(job.installDate)}</p>
          {job.installTime && <p className="text-lg text-body">Between {formatWindow(job.installTime)}</p>}
          <p className="mt-2 text-base text-muted">{address || "No street address yet. Call the office."}</p>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <a href={`tel:${job.phone}`} className="flex flex-col items-center gap-1 rounded-2xl bg-surface-muted py-3 text-base font-semibold text-ink">
              <span className="text-2xl" aria-hidden="true">
                📞
              </span>
              Call
              <span className="text-xs font-normal text-muted">{formatPhone(job.phone)}</span>
            </a>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address || job.zip || "")}`}
              target="_blank"
              rel="noreferrer"
              className="flex flex-col items-center gap-1 rounded-2xl bg-surface-muted py-3 text-base font-semibold text-ink"
            >
              <span className="text-2xl" aria-hidden="true">
                🧭
              </span>
              Directions
              <span className="text-xs font-normal text-muted">Opens maps</span>
            </a>
          </div>
        </div>

        {done ? (
          <div className="mt-4 rounded-3xl bg-brand-strong p-6 text-center text-white shadow-sm">
            <p className="text-5xl" aria-hidden="true">
              ✓
            </p>
            <p className="mt-2 text-2xl font-bold">Job done</p>
            <p className="mt-1 text-base opacity-90">Ended at {timeOf(job.endedAt!, timeZone)}. Nice work!</p>
          </div>
        ) : (
          <ol className="mt-4 space-y-4">
            <Step n={1} title="When you get there" done={arrived}>
              {arrived ? (
                <p className="text-lg font-semibold text-brand-strong">Arrived at {timeOf(job.arrivedAt!, timeZone)}</p>
              ) : (
                <BigButton onClick={() => queue({ leadId: job.id, type: "arrived" })}>I&apos;ve Arrived</BigButton>
              )}
            </Step>

            <Step n={2} title="Start photo" hint="Where the equipment is going, before you start." done={job.startPhotos > 0} locked={!arrived}>
              <PhotoTaker job={job} kind="start" queue={queue} disabled={!arrived} />
            </Step>

            <Step n={3} title="Notes" hint="Anything the office should know. Optional." locked={!arrived}>
              <Notes job={job} timeZone={timeZone} queue={queue} disabled={!arrived} />
            </Step>

            <Step n={4} title="End photo" hint="The finished install or service." done={job.endPhotos > 0} locked={!arrived}>
              <PhotoTaker job={job} kind="end" queue={queue} disabled={!arrived} />
            </Step>

            <Step n={5} title="Finish" locked={!canEnd}>
              {!canEnd && <p className="mb-3 text-base text-muted">Take a start photo and an end photo first.</p>}
              {confirmEnd ? (
                <div className="space-y-3">
                  <p className="text-lg font-semibold text-ink">End this job? You can&apos;t undo this.</p>
                  <div className="grid grid-cols-2 gap-3">
                    <button onClick={() => setConfirmEnd(false)} className="rounded-2xl border-2 border-border-strong py-4 text-lg font-semibold text-ink">
                      Not yet
                    </button>
                    <button
                      onClick={() => {
                        setConfirmEnd(false);
                        queue({ leadId: job.id, type: "end" });
                      }}
                      className="rounded-2xl bg-danger py-4 text-lg font-bold text-white"
                    >
                      Yes, end it
                    </button>
                  </div>
                </div>
              ) : (
                <BigButton onClick={() => setConfirmEnd(true)} disabled={!canEnd} tone="dark">
                  End Job
                </BigButton>
              )}
            </Step>
          </ol>
        )}

        {done && (job.notes.length > 0 || job.pendingNotes.length > 0) && (
          <div className="mt-4 rounded-3xl bg-surface p-5 shadow-sm">
            <h2 className="mb-2 text-lg font-bold text-ink">Your notes</h2>
            <NoteList job={job} timeZone={timeZone} />
          </div>
        )}
      </div>
    </div>
  );
}

function Step({
  n,
  title,
  hint,
  done = false,
  locked = false,
  children,
}: {
  n: number;
  title: string;
  hint?: string;
  done?: boolean;
  locked?: boolean;
  children: React.ReactNode;
}) {
  return (
    <li className={`rounded-3xl bg-surface p-5 shadow-sm transition-opacity ${locked ? "opacity-60" : ""}`}>
      <div className="mb-3 flex items-center gap-3">
        <span
          className={`flex size-9 shrink-0 items-center justify-center rounded-full text-base font-bold ${done ? "bg-brand-strong text-white" : "bg-surface-muted text-body"}`}
        >
          {done ? "✓" : n}
        </span>
        <div>
          <h2 className="text-lg font-bold text-ink">{title}</h2>
          {hint && <p className="text-sm text-muted">{hint}</p>}
        </div>
      </div>
      {children}
    </li>
  );
}

function BigButton({
  children,
  onClick,
  disabled = false,
  tone = "brand",
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  tone?: "brand" | "dark";
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`w-full rounded-2xl py-5 text-xl font-bold text-white shadow-sm active:scale-[0.98] disabled:opacity-40 ${tone === "dark" ? "bg-ink" : "bg-brand-strong"}`}
    >
      {children}
    </button>
  );
}

function PhotoTaker({ job, kind, queue, disabled }: { job: LiveJob; kind: "start" | "end"; queue: Queue; disabled: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const uploaded = kind === "start" ? job.photos.start : job.photos.end;
  const pending = job.pendingPhotos.filter((p) => p.kind === kind);
  const count = uploaded + pending.length;

  return (
    <div>
      {count > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {Array.from({ length: uploaded }, (_, i) => (
            <span key={i} className="flex size-20 items-center justify-center rounded-xl bg-brand-soft text-sm font-semibold text-brand-strong">
              ✓ Sent
            </span>
          ))}
          {pending.map((p) => (
            <span key={p.id} className="relative size-20 overflow-hidden rounded-xl bg-surface-muted">
              {p.url && (
                // eslint-disable-next-line @next/next/no-img-element -- a photo still on the phone
                <img src={p.url} alt="" className="size-full object-cover" />
              )}
              <span className="absolute inset-x-0 bottom-0 bg-ink/70 py-0.5 text-center text-xs font-semibold text-white">Waiting</span>
            </span>
          ))}
        </div>
      )}
      <label
        className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl py-4 text-lg font-bold ${
          count > 0 ? "border-2 border-brand-strong text-brand-strong" : "bg-brand-strong text-white"
        } ${disabled || busy ? "pointer-events-none opacity-40" : ""}`}
      >
        <span aria-hidden="true">📷</span>
        {busy ? "Saving…" : count > 0 ? "Add another photo" : `Take ${kind} photo`}
        <input
          ref={input}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          disabled={disabled || busy}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            setBusy(true);
            try {
              await queue({ leadId: job.id, type: "photo", kind, photo: await shrinkPhoto(file) });
            } finally {
              setBusy(false);
              if (input.current) input.current.value = "";
            }
          }}
        />
      </label>
    </div>
  );
}

function Notes({ job, timeZone, queue, disabled }: { job: LiveJob; timeZone: string; queue: Queue; disabled: boolean }) {
  const [text, setText] = useState("");
  return (
    <div className="space-y-3">
      <NoteList job={job} timeZone={timeZone} />
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        disabled={disabled}
        placeholder="Type a note…"
        className="min-h-28 w-full rounded-2xl border-2 border-border-strong bg-surface p-3 text-lg text-ink placeholder:text-muted focus:border-brand-strong focus:outline-none"
      />
      <button
        onClick={() => {
          queue({ leadId: job.id, type: "note", body: text.trim() });
          setText("");
        }}
        disabled={disabled || !text.trim()}
        className="w-full rounded-2xl border-2 border-brand-strong py-3 text-lg font-bold text-brand-strong disabled:opacity-40"
      >
        Save note
      </button>
    </div>
  );
}

function NoteList({ job, timeZone }: { job: LiveJob; timeZone: string }) {
  const notes = [...job.notes.map((n) => ({ ...n, waiting: false })), ...job.pendingNotes.map((n) => ({ ...n, waiting: true }))];
  if (!notes.length) return null;
  return (
    <ul className="space-y-2">
      {notes.map((n) => (
        <li key={n.id} className="rounded-2xl bg-surface-muted p-3">
          <p className="whitespace-pre-wrap text-base text-ink">{n.body}</p>
          <p className="mt-1 text-xs text-muted">
            {timeOf(n.writtenAt, timeZone)}
            {n.waiting ? " · waiting to upload" : " · sent"}
          </p>
        </li>
      ))}
    </ul>
  );
}
