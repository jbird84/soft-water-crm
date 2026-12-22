import "server-only";
import { periodStart, type Period } from "@/lib/dates";
import { db, unwrap } from "@/lib/server/db";
import { can } from "../auth/permissions";
import type { Viewer } from "../auth/viewer";
import type { PaymentKind } from "../payments/service";
import { getSettings } from "../settings/service";

export type Stats = {
  period: Period;
  completed: number;
  lost: number;
  stillOpen: number;
  /** Only for viewers allowed to see money */
  money: { totalCents: number; byKind: Partial<Record<PaymentKind, number>> } | null;
};

export async function getStats(viewer: Viewer, period: Period): Promise<Stats> {
  const { time_zone } = await getSettings();
  const from = periodStart(period, time_zone);
  const rows = unwrap(
    await db().rpc("crm_stats", { p_from: from?.toISOString() ?? null, p_to: new Date().toISOString() }),
  ) as { completed: number; lost: number; still_open: number; money_cents: number; money_by_kind: Record<string, number> }[];
  const row = rows[0];

  return {
    period,
    completed: Number(row.completed),
    lost: Number(row.lost),
    stillOpen: Number(row.still_open),
    money: can(viewer, "money.view")
      ? { totalCents: Number(row.money_cents), byKind: row.money_by_kind as Partial<Record<PaymentKind, number>> }
      : null,
  };
}
