"use client";

import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useState, useTransition } from "react";
import { moveLeadAction } from "@/modules/leads/actions";
import type { LeadView } from "@/modules/leads/types";
import type { Stage } from "@/modules/pipeline/service";
import { LeadCard } from "./LeadCard";

/** stageId → lead ids, top to bottom */
type Columns = Record<string, string[]>;

function toColumns(stages: Stage[], leads: LeadView[]): Columns {
  const columns: Columns = Object.fromEntries(stages.map((s) => [s.id, []]));
  for (const lead of leads) columns[lead.stageId]?.push(lead.id);
  return columns;
}

export function Board({ stages, leads }: { stages: Stage[]; leads: LeadView[] }) {
  const [columns, setColumns] = useState(() => toColumns(stages, leads));
  const [synced, setSynced] = useState({ stages, leads });
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  // New data from the server (after any change) replaces the local order.
  if (synced.stages !== stages || synced.leads !== leads) {
    setSynced({ stages, leads });
    setColumns(toColumns(stages, leads));
  }

  const byId = new Map(leads.map((l) => [l.id, l]));
  const sensors = useSensors(
    // A small drag distance keeps taps on the card's buttons working.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const columnOf = (id: string) => (id in columns ? id : Object.keys(columns).find((key) => columns[key].includes(id)));

  const onDragStart = ({ active }: DragStartEvent) => setActiveId(String(active.id));

  // Moving between columns while dragging, so the card shows where it'll land.
  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    const from = columnOf(String(active.id));
    const to = columnOf(String(over.id));
    if (!from || !to || from === to) return;
    setColumns((prev) => {
      const target = prev[to];
      const overIndex = target.indexOf(String(over.id));
      const index = overIndex === -1 ? target.length : overIndex;
      return {
        ...prev,
        [from]: prev[from].filter((id) => id !== active.id),
        [to]: [...target.slice(0, index), String(active.id), ...target.slice(index)],
      };
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveId(null);
    if (!over) return;
    const leadId = String(active.id);
    const stageId = columnOf(leadId);
    if (!stageId) return;

    let ordered = columns[stageId];
    const overIndex = ordered.indexOf(String(over.id));
    const activeIndex = ordered.indexOf(leadId);
    if (overIndex !== -1 && overIndex !== activeIndex) ordered = arrayMove(ordered, activeIndex, overIndex);
    setColumns((prev) => ({ ...prev, [stageId]: ordered }));

    const lead = byId.get(leadId);
    const unchanged = lead?.stageId === stageId && overIndex === activeIndex;
    if (unchanged) return;
    startTransition(async () => {
      const result = await moveLeadAction(leadId, stageId, ordered);
      if (!result.ok) {
        setError(result.error);
        setColumns(toColumns(stages, leads));
      } else setError(null);
    });
  };

  const active = activeId ? byId.get(activeId) : null;

  return (
    <>
      {error && <p className="mb-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={() => {
          setActiveId(null);
          setColumns(toColumns(stages, leads));
        }}
      >
        <div className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-4 sm:-mx-8 sm:px-8">
          {stages.map((stage) => (
            <Column key={stage.id} stage={stage} ids={columns[stage.id] ?? []} byId={byId} />
          ))}
        </div>
        <DragOverlay>{active && <LeadCard lead={active} stage={stages.find((s) => s.id === columnOf(active.id))} dragging />}</DragOverlay>
      </DndContext>
    </>
  );
}

function Column({ stage, ids, byId }: { stage: Stage; ids: string[]; byId: Map<string, LeadView> }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });

  return (
    <section className="flex w-72 shrink-0 flex-col rounded-xl bg-surface-muted">
      <header className="flex items-center gap-2 px-3 pt-3 pb-2">
        <span className="size-2.5 rounded-full" style={{ background: stage.color }} />
        <h2 className="text-sm font-semibold text-ink">{stage.name}</h2>
        <span className="ml-auto rounded-full bg-surface px-2 text-xs font-medium text-muted">{ids.length}</span>
      </header>
      <SortableContext id={stage.id} items={ids} strategy={verticalListSortingStrategy}>
        <div
          ref={setNodeRef}
          className={`flex min-h-32 flex-1 flex-col gap-2 rounded-b-xl p-2 transition-colors ${isOver ? "bg-brand-soft" : ""}`}
        >
          {ids.map((id) => {
            const lead = byId.get(id);
            return lead ? <SortableCard key={id} lead={lead} stage={stage} /> : null;
          })}
          {ids.length === 0 && <p className="px-2 py-6 text-center text-xs text-muted">Drop a lead here</p>}
        </div>
      </SortableContext>
    </section>
  );
}

function SortableCard({ lead, stage }: { lead: LeadView; stage: Stage }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: lead.id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={isDragging ? "opacity-40" : ""}
      {...attributes}
      {...listeners}
    >
      <LeadCard lead={lead} stage={stage} />
    </div>
  );
}
