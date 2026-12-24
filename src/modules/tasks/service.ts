import "server-only";
import { db, unwrap } from "@/lib/server/db";
import { UserError } from "@/lib/result";
import type { Viewer } from "../auth/viewer";

/**
 * The to-do list. A task is for everyone (assignedTo null) or for one user,
 * and only that user sees it. Every read and write here goes through that
 * rule, so a task for someone else can't be seen or changed by id either.
 */
export type Task = {
  id: string;
  dueDate: string;
  note: string;
  assignedTo: { id: string; name: string } | null;
  contact: { id: string; name: string } | null;
  lead: { id: string; title: string } | null;
  products: { id: string; name: string }[];
  createdBy: string | null;
  createdAt: string;
  completedAt: string | null;
  completedBy: string | null;
};

type Row = {
  id: string;
  due_date: string;
  note: string;
  created_at: string;
  completed_at: string | null;
  assignee: { id: string; name: string } | null;
  creator: { name: string } | null;
  finisher: { name: string } | null;
  contact: { id: string; first_name: string; last_name: string } | null;
  lead: { id: string; title: string } | null;
  products: { product: { id: string; name: string } | null }[];
};

const SELECT =
  "id, due_date, note, created_at, completed_at, " +
  "assignee:crm_users!tasks_assigned_to_fkey(id, name), creator:crm_users!tasks_created_by_fkey(name), " +
  "finisher:crm_users!tasks_completed_by_fkey(name), contact:contacts(id, first_name, last_name), lead:leads(id, title), " +
  "products:task_products(product:products(id, name))";

const toTask = (r: Row): Task => ({
  id: r.id,
  dueDate: r.due_date,
  note: r.note,
  assignedTo: r.assignee,
  contact: r.contact && { id: r.contact.id, name: [r.contact.first_name, r.contact.last_name].filter(Boolean).join(" ") || "No name" },
  lead: r.lead,
  products: r.products.flatMap((p) => (p.product ? [p.product] : [])),
  createdBy: r.creator?.name ?? null,
  createdAt: r.created_at,
  completedAt: r.completed_at,
  completedBy: r.finisher?.name ?? null,
});

/** Only tasks for everyone, plus the viewer's own. */
const visible = (viewer: Viewer) => `assigned_to.is.null,assigned_to.eq.${viewer.id}`;

/** How long finished tasks stay on the list. */
const DONE_DAYS = 14;

/**
 * Open tasks by due date, then ones finished in the last two weeks.
 * Narrow it to one customer or one job with contactId / leadId.
 */
export async function listTasks(viewer: Viewer, filter: { contactId?: string; leadId?: string } = {}): Promise<Task[]> {
  const base = () => {
    let q = db().from("tasks").select(SELECT).or(visible(viewer));
    if (filter.contactId) q = q.eq("contact_id", filter.contactId);
    if (filter.leadId) q = q.eq("lead_id", filter.leadId);
    return q;
  };
  const since = new Date(Date.now() - DONE_DAYS * 86_400_000).toISOString();
  const [open, done] = await Promise.all([
    base().is("completed_at", null).order("due_date").order("created_at"),
    base().gte("completed_at", since).order("completed_at", { ascending: false }),
  ]);
  return [...(unwrap(open) as unknown as Row[]), ...(unwrap(done) as unknown as Row[])].map(toTask);
}

export type TaskInput = {
  dueDate: string;
  note: string;
  assignedTo: string | null;
  contactId: string | null;
  leadId: string | null;
  productIds: string[];
};

const checkDate = (date: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new UserError("Pick a date for the task.");
  return date;
};

export async function createTask(viewer: Viewer, input: TaskInput): Promise<string> {
  const note = input.note.trim();
  if (!note) throw new UserError("Write what the task is.");
  const dueDate = checkDate(input.dueDate);

  if (input.assignedTo) {
    const { data } = await db().from("crm_users").select("active").eq("id", input.assignedTo).maybeSingle();
    if (!data?.active) throw new UserError("That user isn't active anymore. Pick someone else.");
  }
  // A job brings its customer along.
  let contactId = input.contactId;
  if (input.leadId) {
    const { data } = await db().from("leads").select("contact_id").eq("id", input.leadId).maybeSingle();
    if (!data) throw new UserError("That job no longer exists.");
    contactId = data.contact_id;
  } else if (contactId) {
    const { data } = await db().from("contacts").select("id").eq("id", contactId).maybeSingle();
    if (!data) throw new UserError("That customer no longer exists.");
  }

  const row = unwrap(
    await db()
      .from("tasks")
      .insert({ due_date: dueDate, note, assigned_to: input.assignedTo, contact_id: contactId, lead_id: input.leadId, created_by: viewer.id })
      .select("id")
      .single(),
  ) as { id: string };

  const productIds = [...new Set(input.productIds)];
  if (productIds.length) {
    const linked = await db().from("task_products").insert(productIds.map((product_id) => ({ task_id: row.id, product_id })));
    if (linked.error) {
      await db().from("tasks").delete().eq("id", row.id);
      throw new UserError("One of those products no longer exists. Try again.");
    }
  }
  return row.id;
}

/** Changes a task the viewer can see; says so when it's gone or someone else's. */
async function change(viewer: Viewer, id: string, patch: Record<string, string | null>) {
  const { data, error } = await db().from("tasks").update(patch).eq("id", id).or(visible(viewer)).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new UserError("That task was removed or isn't yours.");
}

export const rescheduleTask = (viewer: Viewer, id: string, dueDate: string) => change(viewer, id, { due_date: checkDate(dueDate) });

export const setTaskDone = (viewer: Viewer, id: string, done: boolean) =>
  change(viewer, id, done ? { completed_at: new Date().toISOString(), completed_by: viewer.id } : { completed_at: null, completed_by: null });

export async function deleteTask(viewer: Viewer, id: string) {
  const { data, error } = await db().from("tasks").delete().eq("id", id).or(visible(viewer)).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new UserError("That task was already removed or isn't yours.");
}

