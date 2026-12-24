"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { addDays, formatDay, formatDateTime, todayIn } from "@/lib/dates";
import { formatPhone } from "@/lib/phone";
import type { Task } from "@/modules/tasks/service";
import {
  createTaskAction,
  deleteTaskAction,
  rescheduleTaskAction,
  searchContactsAction,
  setTaskDoneAction,
  taskOptionsAction,
} from "@/modules/tasks/actions";
import { Button } from "@/ui/Button";
import { Field, FormError, Input, Select, Textarea } from "@/ui/Field";
import { Modal, type Resettable, withReset } from "@/ui/Modal";

type Option = { id: string; name: string };
type Preset = { contact?: Option; lead?: { id: string; title: string } };

const today = () => todayIn(Intl.DateTimeFormat().resolvedOptions().timeZone);

// ─── Adding a task ──────────────────────────────────────────────────────────

/**
 * "Add a task". From a lead card or a customer, the task is linked to them
 * (preset); from the Tasks tab, a customer can be searched for.
 */
export const AddTaskButton = withReset(function AddTaskButton({
  preset,
  label = "Add a task",
  size = "sm",
  variant = "secondary",
  fullWidth = false,
  reset,
}: {
  preset?: Preset;
  label?: string;
  size?: "sm" | "md";
  variant?: "primary" | "secondary";
  fullWidth?: boolean;
} & Resettable) {
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<{ users: Option[]; products: Option[] } | null>(null);
  const [dueDate, setDueDate] = useState(today);
  const [note, setNote] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [contact, setContact] = useState<Option | null>(preset?.contact ?? null);
  const [productIds, setProductIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open || options) return;
    taskOptionsAction().then((r) => (r.ok ? setOptions(r.data) : setError(r.error)));
  }, [open, options]);

  return (
    <>
      <Button size={size} variant={variant} className={fullWidth ? "w-full" : ""} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Modal open={open} onClose={reset} title={preset?.contact ? `Task for ${preset.contact.name}` : "New task"}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            startTransition(async () => {
              const result = await createTaskAction({
                dueDate,
                note,
                assignedTo: assignedTo || null,
                contactId: contact?.id ?? null,
                leadId: preset?.lead?.id ?? null,
                productIds,
              });
              if (result.ok) reset();
              else setError(result.error);
            });
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Date">
              <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
            </Field>
            <Field label="Who it's for" hint={assignedTo ? "Only they will see it" : "Every user sees it"}>
              <Select value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)}>
                <option value="">Everyone</option>
                {options?.users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="What needs doing">
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Call to confirm the install time" required autoFocus />
          </Field>

          {preset?.contact ? (
            <p className="text-sm text-body">
              Linked to <span className="font-semibold text-ink">{preset.contact.name}</span>
              {preset.lead && <span className="text-muted"> · {preset.lead.title}</span>}
            </p>
          ) : (
            <ContactPicker value={contact} onChange={setContact} />
          )}

          {options && options.products.length > 0 && (
            <fieldset>
              <legend className="mb-1 text-sm font-medium text-ink">Products (optional)</legend>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {options.products.map((p) => (
                  <label key={p.id} className="flex items-center gap-2 text-sm text-body">
                    <input
                      type="checkbox"
                      checked={productIds.includes(p.id)}
                      onChange={(e) => setProductIds((ids) => (e.target.checked ? [...ids, p.id] : ids.filter((id) => id !== p.id)))}
                      className="size-4 accent-brand-strong"
                    />
                    {p.name}
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          <FormError message={error} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={reset}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || !note.trim() || !dueDate}>
              {pending ? "Adding…" : "Add task"}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
});

/** Search for anyone in the CRM by name, phone or email. */
function ContactPicker({ value, onChange }: { value: Option | null; onChange: (c: Option | null) => void }) {
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<{ id: string; name: string; phone: string }[]>([]);

  useEffect(() => {
    if (search.trim().length < 2) return;
    let current = true;
    const timer = setTimeout(() => {
      searchContactsAction(search).then((r) => current && r.ok && setResults(r.data));
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [search]);

  if (value) {
    return (
      <div>
        <p className="mb-1 text-sm font-medium text-ink">Customer</p>
        <div className="flex items-center justify-between gap-2 rounded-lg border border-border-strong px-3 py-2 text-sm">
          <span className="font-semibold text-ink">{value.name}</span>
          <button type="button" onClick={() => onChange(null)} className="text-muted underline hover:text-ink">
            Change
          </button>
        </div>
      </div>
    );
  }
  const shown = search.trim().length < 2 ? [] : results;
  return (
    <Field label="Customer (optional)">
      <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or phone" autoComplete="off" />
      {shown.length > 0 && (
        <ul className="mt-1 max-h-48 overflow-y-auto rounded-lg border border-border">
          {shown.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => onChange({ id: c.id, name: c.name })}
                className="flex w-full justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-surface-muted"
              >
                <span className="font-medium text-ink">{c.name}</span>
                <span className="text-muted">{formatPhone(c.phone)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Field>
  );
}

// ─── The list ───────────────────────────────────────────────────────────────

/** Open tasks grouped by when they're due, then recently finished ones. */
export function TaskList({ tasks, today, showCustomer = true }: { tasks: Task[]; today: string; showCustomer?: boolean }) {
  const open = tasks.filter((t) => !t.completedAt);
  const done = tasks.filter((t) => t.completedAt);
  const tomorrow = addDays(today, 1);
  const groups = [
    { title: "Overdue", tone: "text-danger", items: open.filter((t) => t.dueDate < today) },
    { title: "Today", tone: "text-brand-strong", items: open.filter((t) => t.dueDate === today) },
    { title: "Tomorrow", tone: "text-ink", items: open.filter((t) => t.dueDate === tomorrow) },
    { title: "Coming up", tone: "text-ink", items: open.filter((t) => t.dueDate > tomorrow) },
    { title: "Done", tone: "text-muted", items: done },
  ].filter((g) => g.items.length);

  if (!groups.length) return <p className="px-5 py-4 text-sm text-muted">No tasks.</p>;
  return (
    <div className="divide-y divide-border">
      {groups.map((g) => (
        <section key={g.title}>
          <h3 className={`px-5 pt-4 pb-1 text-xs font-semibold tracking-wide uppercase ${g.tone}`}>
            {g.title} ({g.items.length})
          </h3>
          <ul className="divide-y divide-border">
            {g.items.map((t) => (
              <TaskRow key={t.id} task={t} today={today} showCustomer={showCustomer} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function TaskRow({ task, today, showCustomer }: { task: Task; today: string; showCustomer: boolean }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const done = Boolean(task.completedAt);
  const run = (action: () => Promise<{ ok: boolean; error?: string }>) =>
    startTransition(async () => {
      setError(null);
      const result = await action();
      if (!result.ok) setError(result.error ?? "Something went wrong.");
    });

  return (
    <li className={`flex gap-3 px-5 py-3 ${pending ? "opacity-60" : ""}`}>
      <input
        type="checkbox"
        checked={done}
        disabled={pending}
        onChange={(e) => run(() => setTaskDoneAction(task.id, e.target.checked))}
        aria-label={done ? "Mark not done" : "Mark done"}
        className="mt-1 size-5 shrink-0 accent-brand-strong"
      />
      <div className="min-w-0 flex-1">
        <p className={`whitespace-pre-wrap text-sm ${done ? "text-muted line-through" : "text-ink"}`}>{task.note}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          <span className={!done && task.dueDate < today ? "font-semibold text-danger" : "font-medium text-body"}>{formatDay(task.dueDate)}</span>
          <span className={`rounded-full px-2 py-0.5 font-medium ${task.assignedTo ? "bg-warning-soft text-warning" : "bg-surface-muted text-body"}`}>
            {task.assignedTo ? `Only ${task.assignedTo.name}` : "Everyone"}
          </span>
          {showCustomer && task.contact && (
            <Link href={`/customers/${task.contact.id}`} className="font-medium text-brand-strong hover:underline">
              {task.contact.name}
            </Link>
          )}
          {task.lead && (
            <Link href={`/leads/${task.lead.id}`} className="hover:underline">
              {task.lead.title}
            </Link>
          )}
          {task.products.map((p) => (
            <span key={p.id} className="rounded-full bg-brand-soft px-2 py-0.5 font-medium text-brand-strong">
              {p.name}
            </span>
          ))}
        </div>
        <p className="mt-1 text-xs text-muted">
          {done
            ? `Done${task.completedBy ? ` by ${task.completedBy}` : ""} · ${formatDateTime(task.completedAt!)}`
            : `Added${task.createdBy ? ` by ${task.createdBy}` : ""} · ${formatDateTime(task.createdAt)}`}
        </p>
        {error && <p className="mt-1 text-xs text-danger">{error}</p>}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-start">
        {!done && <RescheduleButton task={task} />}
        <Button
          size="sm"
          variant="ghost"
          className="text-danger"
          disabled={pending}
          onClick={() => confirm("Remove this task?") && run(() => deleteTaskAction(task.id))}
        >
          Remove
        </Button>
      </div>
    </li>
  );
}

const RescheduleButton = withReset(function RescheduleButton({ task, reset }: { task: Task } & Resettable) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(task.dueDate);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const save = (to: string) =>
    startTransition(async () => {
      const result = await rescheduleTaskAction(task.id, to);
      if (result.ok) reset();
      else setError(result.error);
    });
  const base = today();

  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        Reschedule
      </Button>
      <Modal open={open} onClose={reset} title="Reschedule the task">
        <div className="space-y-4">
          <p className="text-sm text-body">{task.note}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" disabled={pending} onClick={() => save(addDays(base, 1))}>
              Tomorrow
            </Button>
            <Button size="sm" variant="secondary" disabled={pending} onClick={() => save(addDays(base, 7))}>
              Next week
            </Button>
          </div>
          <Field label="Or pick a date">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <FormError message={error} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={reset}>
              Cancel
            </Button>
            <Button disabled={pending || !date || date === task.dueDate} onClick={() => save(date)}>
              {pending ? "Saving…" : "Save date"}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
});
