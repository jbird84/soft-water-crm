import Link from "next/link";
import { formatDateTime } from "@/lib/dates";
import type { ContractorNote, JobPhoto } from "@/modules/crew/service";
import { Card, CardHeader } from "@/ui/Page";

/** What the contractor did in the app: arrived, photos, notes, ended. */
export function JobProgress({
  arrivedAt,
  endedAt,
  photos,
  notes,
  timeZone,
}: {
  arrivedAt: string | null;
  endedAt: string | null;
  photos: JobPhoto[];
  notes: ContractorNote[];
  timeZone: string;
}) {
  const status = endedAt ? "Job ended" : arrivedAt ? "On site now" : "Not started";
  const color = endedAt ? "#3f7f6c" : arrivedAt ? "#d9822b" : "#94a3b8";

  return (
    <Card>
      <CardHeader
        title="Contractor app"
        actions={
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
            <span className="size-2.5 rounded-full" style={{ background: color }} />
            {status}
          </span>
        }
      />
      <div className="space-y-5 p-5">
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">Arrived</dt>
            <dd className="text-ink">{arrivedAt ? formatDateTime(arrivedAt, timeZone) : "—"}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">Ended</dt>
            <dd className="text-ink">{endedAt ? formatDateTime(endedAt, timeZone) : "—"}</dd>
          </div>
        </dl>

        <PhotoSets photos={photos} timeZone={timeZone} />

        {notes.length > 0 && (
          <div>
            <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Their notes</h3>
            <ul className="space-y-2">
              {notes.map((n) => (
                <li key={n.id} className="rounded-lg bg-surface-muted p-3">
                  <p className="whitespace-pre-wrap text-sm text-ink">{n.body}</p>
                  <p className="mt-1 text-xs text-muted">
                    {n.contractorName ?? "Contractor"} · {formatDateTime(n.writtenAt, timeZone)}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Card>
  );
}

/** Start and end photos side by side; each opens full size. */
function PhotoSets({ photos, timeZone }: { photos: JobPhoto[]; timeZone: string }) {
  return (["start", "end"] as const).map((kind) => {
    const list = photos.filter((p) => p.kind === kind);
    return (
      <div key={kind}>
        <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">{kind === "start" ? "Start photos" : "End photos"}</h3>
        {list.length === 0 ? (
          <p className="text-sm text-muted">None yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {list.map((p) => (
              <a key={p.id} href={p.url} target="_blank" rel="noreferrer" title={formatDateTime(p.takenAt, timeZone)}>
                {/* eslint-disable-next-line @next/next/no-img-element -- signed link that expires */}
                <img src={p.url} alt={`${kind} photo`} className="size-28 rounded-lg object-cover hover:opacity-90" />
              </a>
            ))}
          </div>
        )}
      </div>
    );
  });
}

/** For a customer's profile: the contractor's photos from each of their jobs. */
export function CustomerJobPhotos({ photos, timeZone }: { photos: JobPhoto[]; timeZone: string }) {
  const jobs = [...new Map(photos.map((p) => [p.leadId, p.job])).entries()];
  return (
    <Card>
      <CardHeader title={`Job Photos (${photos.length})`} />
      {jobs.length === 0 ? (
        <p className="px-5 py-4 text-sm text-muted">Start and end photos contractors take in the app show up here.</p>
      ) : (
        <div className="divide-y divide-border">
          {jobs.map(([leadId, job]) => (
            <div key={leadId} className="space-y-4 p-5">
              <Link href={`/leads/${leadId}`} className="font-medium text-ink hover:text-brand-strong">
                {job}
              </Link>
              <PhotoSets photos={photos.filter((p) => p.leadId === leadId)} timeZone={timeZone} />
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
