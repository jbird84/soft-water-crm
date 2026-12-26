/**
 * GET /api/blog: the website's published articles, newest first (public;
 * letsgoh2o.com caches it and is told to refresh when one is published).
 */
import { NextResponse } from "next/server";
import { listPublished } from "@/modules/blog/service";

export async function GET() {
  try {
    return NextResponse.json({ posts: await listPublished() }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("Blog list failed", err);
    return NextResponse.json({ error: "Couldn't load the blog." }, { status: 500 });
  }
}
