/**
 * Reminds the office about leads that have gone a day with nothing new on
 * their timeline. Vercel's free plan only allows daily cron jobs, so
 * vercel.json lists one per hour from 13:00 to 02:00 UTC, and runs outside
 * 8am to 8pm business time do nothing (that covers daylight saving too).
 */
import { NextResponse, type NextRequest } from "next/server";
import { alertStaleLeads } from "@/modules/notify/office";
import { getSettings } from "@/modules/settings/service";

const FIRST_HOUR = 8;
const LAST_HOUR = 20;

export async function GET(request: NextRequest) {
  // Vercel sends this header on its scheduled runs when CRON_SECRET is set.
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  }
  const { time_zone } = await getSettings();
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: time_zone, hour: "numeric", hourCycle: "h23" }).format(new Date()));
  if (hour < FIRST_HOUR || hour > LAST_HOUR) return NextResponse.json({ skipped: "outside business hours" });
  try {
    return NextResponse.json({ alerted: await alertStaleLeads() });
  } catch (err) {
    console.error("Alerts cron failed", err);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
