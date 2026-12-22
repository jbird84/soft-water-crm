import "server-only";
import { db, unwrap } from "@/lib/server/db";
import { UserError } from "@/lib/result";

/**
 * The Leads board columns. Stages with a systemKey are the ones the CRM uses
 * on its own (payments, Complete Job): they can be renamed and recolored, not
 * deleted. Others come and go freely.
 */
export type SystemKey = "unpaid" | "partial" | "paid" | "scheduled" | "installed";

export type Stage = {
  id: string;
  name: string;
  color: string;
  position: number;
  systemKey: SystemKey | null;
};

type Row = { id: string; name: string; color: string; position: number; system_key: SystemKey | null };

const toStage = (r: Row): Stage => ({ id: r.id, name: r.name, color: r.color, position: r.position, systemKey: r.system_key });

const HEX = /^#[0-9a-f]{6}$/i;

export async function listStages(): Promise<Stage[]> {
  const rows = unwrap(await db().from("pipeline_stages").select("*").order("position")) as Row[];
  return rows.map(toStage);
}

export async function stageBySystemKey(key: SystemKey): Promise<Stage> {
  const row = unwrap(await db().from("pipeline_stages").select("*").eq("system_key", key).single()) as Row;
  return toStage(row);
}

function cleanName(name: string) {
  const clean = name.trim();
  if (!clean) throw new UserError("Give the stage a name.");
  if (clean.length > 40) throw new UserError("Keep the name under 40 characters.");
  return clean;
}

export async function addStage(name: string, color: string) {
  if (!HEX.test(color)) throw new UserError("Pick a color.");
  const stages = await listStages();
  const position = Math.max(0, ...stages.map((s) => s.position)) + 1;
  unwrap(await db().from("pipeline_stages").insert({ name: cleanName(name), color, position }));
}

export async function updateStage(id: string, changes: { name?: string; color?: string }) {
  const patch: Partial<Row> = {};
  if (changes.name !== undefined) patch.name = cleanName(changes.name);
  if (changes.color !== undefined) {
    if (!HEX.test(changes.color)) throw new UserError("Pick a color.");
    patch.color = changes.color;
  }
  unwrap(await db().from("pipeline_stages").update(patch).eq("id", id));
}

/** Saves a new column order: ids from left to right. */
export async function reorderStages(ids: string[]) {
  const stages = await listStages();
  if (ids.length !== stages.length || !stages.every((s) => ids.includes(s.id))) {
    throw new UserError("The stage list changed. Reload and try again.");
  }
  await Promise.all(
    ids.map(async (id, i) => unwrap(await db().from("pipeline_stages").update({ position: i + 1 }).eq("id", id))),
  );
}

export async function deleteStage(id: string) {
  const stage = toStage(unwrap(await db().from("pipeline_stages").select("*").eq("id", id).single()) as Row);
  if (stage.systemKey) throw new UserError(`"${stage.name}" is used by the CRM itself and can't be deleted. You can rename it.`);

  const { count } = await db().from("leads").select("id", { count: "exact", head: true }).eq("stage_id", id);
  if (count) throw new UserError(`Move the ${count} lead${count === 1 ? "" : "s"} out of "${stage.name}" first.`);

  unwrap(await db().from("pipeline_stages").delete().eq("id", id));
}
