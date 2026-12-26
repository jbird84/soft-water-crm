/**
 * The blog writer's schedule (vercel.json): Monday, Wednesday and Friday it
 * runs twice, a few hours apart. Each run does one step: research the next
 * keyword, or write the article it researched. Drafts wait for approval in
 * the CRM's Blog tab.
 */
import { NextResponse, type NextRequest } from "next/server";
import { UserError } from "@/lib/result";
import { advance } from "@/modules/blog/service";

export const maxDuration = 300;

export async function GET(request: NextRequest) {
  // Vercel sends this header on its scheduled runs when CRON_SECRET is set.
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  }
  if (!process.env.ANTHROPIC_API_KEY?.trim()) return NextResponse.json({ skipped: "ANTHROPIC_API_KEY isn't set" });
  try {
    return NextResponse.json({ done: await advance() });
  } catch (err) {
    console.error("Blog cron failed", err);
    return NextResponse.json({ error: err instanceof UserError ? err.message : "failed" }, { status: 500 });
  }
}
