"use client";

import { useState, useTransition } from "react";
import type { ActionResult } from "@/lib/result";
import type { Stage } from "@/modules/pipeline/service";
import { addStageAction, deleteStageAction, reorderStagesAction, updateStageAction } from "@/modules/settings/actions";
import { Button } from "@/ui/Button";
import { FormError, Input } from "@/ui/Field";

export function StageEditor({ stages }: { stages: Stage[] }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState("#74b3a0");

  const run = (fn: () => Promise<ActionResult>, after?: () => void) =>
    startTransition(async () => {
      const result = await fn();
      setError(result.ok ? null : result.error);
      if (result.ok) after?.();
    });

  const move = (index: number, by: -1 | 1) => {
    const ids = stages.map((s) => s.id);
    [ids[index], ids[index + by]] = [ids[index + by], ids[index]];
    run(() => reorderStagesAction(ids));
  };

  return (
    <div className="space-y-3">
      <ul className="space-y-2">
        {stages.map((stage, i) => (
          <li key={stage.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-2">
            <input
              type="color"
              aria-label={`Color for ${stage.name}`}
              defaultValue={stage.color}
              onBlur={(e) => e.target.value !== stage.color && run(() => updateStageAction(stage.id, { color: e.target.value }))}
              className="size-9 cursor-pointer rounded border border-border"
            />
            <Input
              aria-label="Stage name"
              defaultValue={stage.name}
              onBlur={(e) => e.target.value !== stage.name && run(() => updateStageAction(stage.id, { name: e.target.value }))}
              className="h-9 min-w-40 flex-1"
            />
            {stage.systemKey && <span className="text-xs text-muted">Used by the CRM</span>}
            <div className="flex gap-1">
              <Button size="sm" variant="ghost" aria-label="Move up" disabled={pending || i === 0} onClick={() => move(i, -1)}>
                ↑
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label="Move down"
                disabled={pending || i === stages.length - 1}
                onClick={() => move(i, 1)}
              >
                ↓
              </Button>
              {!stage.systemKey && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-danger"
                  disabled={pending}
                  onClick={() => confirm(`Delete the "${stage.name}" stage?`) && run(() => deleteStageAction(stage.id))}
                >
                  Delete
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => addStageAction(newName, newColor), () => setNewName(""));
        }}
      >
        <input
          type="color"
          aria-label="New stage color"
          value={newColor}
          onChange={(e) => setNewColor(e.target.value)}
          className="size-9 cursor-pointer rounded border border-border"
        />
        <Input
          placeholder="New stage name"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          className="h-9 min-w-40 flex-1"
          required
        />
        <Button type="submit" size="sm" disabled={pending}>
          Add stage
        </Button>
      </form>
      <FormError message={error} />
    </div>
  );
}
