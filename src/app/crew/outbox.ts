/**
 * The phone's outbox: everything the contractor does is saved here first
 * (IndexedDB, so photos fit), then sent to the CRM in order whenever there's
 * signal. Nothing is lost if the app is closed or the phone has no service.
 */

export type OpType = "arrived" | "photo" | "note" | "end";

export type Op = {
  id: string; // also the photo's / note's id in the CRM, so a resend saves once
  leadId: string;
  type: OpType;
  at: string; // when it happened, ISO
  kind?: "start" | "end"; // photo
  photo?: Blob; // photo
  body?: string; // note
  seq: number; // keeps them in the order they happened
};

const DB_NAME = "crew";
const STORE = "outbox";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, body: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = body(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function listOps(): Promise<Op[]> {
  const all = await run("readonly", (s) => s.getAll() as IDBRequest<Op[]>);
  return all.sort((a, b) => a.seq - b.seq);
}

export async function addOp(op: Omit<Op, "id" | "seq" | "at"> & { id?: string }): Promise<Op> {
  const full: Op = { ...op, id: op.id ?? crypto.randomUUID(), at: new Date().toISOString(), seq: Date.now() + Math.random() };
  await run("readwrite", (s) => s.put(full));
  return full;
}

export async function removeOp(id: string): Promise<void> {
  await run("readwrite", (s) => s.delete(id));
}

export type SendResult = { ok: true } | { ok: false; retry: true } | { ok: false; retry: false; error: string } | { ok: false; signedOut: true };

/** Sends one item. retry: no signal or a hiccup, try again later; otherwise it won't ever work. */
export async function sendOp(op: Op): Promise<SendResult> {
  const form = new FormData();
  form.set("id", op.id);
  form.set("leadId", op.leadId);
  form.set("type", op.type);
  form.set("at", op.at);
  if (op.kind) form.set("kind", op.kind);
  if (op.photo) form.set("photo", op.photo, `${op.id}.jpg`);
  if (op.body) form.set("body", op.body);

  try {
    const res = await fetch("/api/crew/sync", { method: "POST", body: form, credentials: "same-origin" });
    if (res.ok) return { ok: true };
    if (res.status === 401) return { ok: false, signedOut: true };
    if (res.status === 422) {
      const { error } = (await res.json().catch(() => ({}))) as { error?: string };
      return { ok: false, retry: false, error: error ?? "Something couldn't be saved." };
    }
    return { ok: false, retry: true };
  } catch {
    return { ok: false, retry: true };
  }
}
