import "server-only";
import { db, unwrap } from "@/lib/server/db";
import { UserError } from "@/lib/result";
import { slugify, type BlogKeyword, type BlogPost, type BlogStatus, type FaqItem, type Source } from "@/lib/blog";
import { planKeywords, research, siteFacts, write } from "./writer";

/**
 * The blog writer for letsgoh2o.com (Soro, built in). Three times a week a
 * cron job (app/api/cron/blog) researches the next keyword in the plan, and
 * a later run writes the article. Drafts wait in the CRM's Blog tab until an
 * admin publishes them; the website reads published posts from /api/blog.
 */

type PostRow = {
  id: string;
  keyword: string;
  keyword_id: string | null;
  status: BlogStatus;
  slug: string | null;
  title: string | null;
  meta_description: string | null;
  excerpt: string | null;
  body_md: string | null;
  faq: FaqItem[];
  sources: Source[];
  research: string | null;
  error: string | null;
  cost_cents: number;
  created_at: string;
  updated_at: string;
  published_at: string | null;
};

const toPost = (r: PostRow): BlogPost => ({
  id: r.id,
  keyword: r.keyword,
  status: r.status,
  slug: r.slug,
  title: r.title,
  metaDescription: r.meta_description,
  excerpt: r.excerpt,
  bodyMd: r.body_md,
  faq: r.faq ?? [],
  sources: r.sources ?? [],
  hasResearch: Boolean(r.research),
  error: r.error,
  costCents: Number(r.cost_cents),
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  publishedAt: r.published_at,
});

// ─── Reading ────────────────────────────────────────────────────────────────

export async function listPosts(): Promise<BlogPost[]> {
  const rows = unwrap(await db().from("blog_posts").select("*").order("created_at", { ascending: false })) as PostRow[];
  return rows.map(toPost);
}

export async function getPost(id: string): Promise<BlogPost | null> {
  const { data } = await db().from("blog_posts").select("*").eq("id", id).maybeSingle();
  return data ? toPost(data as PostRow) : null;
}

export async function listKeywords(): Promise<BlogKeyword[]> {
  const rows = unwrap(
    await db().from("blog_keywords").select("*").eq("status", "queued").order("priority", { ascending: false }).order("created_at"),
  ) as { id: string; keyword: string; angle: string | null; priority: number; source: "plan" | "manual"; created_at: string }[];
  return rows.map((r) => ({ id: r.id, keyword: r.keyword, angle: r.angle, priority: r.priority, source: r.source, createdAt: r.created_at }));
}

/** For the website: published posts, newest first. */
export type PublicPost = {
  slug: string;
  title: string;
  metaDescription: string;
  excerpt: string;
  bodyMd: string;
  faq: FaqItem[];
  keyword: string;
  publishedAt: string;
  updatedAt: string;
};

export async function listPublished(): Promise<PublicPost[]> {
  const rows = unwrap(
    await db().from("blog_posts").select("*").eq("status", "published").order("published_at", { ascending: false }),
  ) as PostRow[];
  return rows.map((r) => ({
    slug: r.slug ?? "",
    title: r.title ?? "",
    metaDescription: r.meta_description ?? "",
    excerpt: r.excerpt ?? "",
    bodyMd: r.body_md ?? "",
    faq: r.faq ?? [],
    keyword: r.keyword,
    publishedAt: r.published_at ?? r.created_at,
    updatedAt: r.updated_at,
  }));
}

// ─── The keyword plan ───────────────────────────────────────────────────────

const SEEDS = [
  "water softener",
  "water softener cost",
  "do i need a water softener",
  "hard water",
  "hard water stains",
  "hard water hair",
  "hard water skin",
  "soft water",
  "reverse osmosis",
  "reverse osmosis system",
  "is reverse osmosis water",
  "water softener vs",
  "water softener installation",
  "how does a water softener",
  "water softener salt",
  "signs of hard water",
  "best water for drinking",
  "chlorine taste in water",
  "scale buildup",
  "water heater hard water",
];

/** What people type after each seed, from Google's autocomplete. */
async function googleSuggestions(): Promise<string[]> {
  const results = await Promise.all(
    SEEDS.map(async (seed) => {
      try {
        const res = await fetch(`https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=${encodeURIComponent(seed)}`, {
          cache: "no-store",
          signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) return [];
        const [, list] = (await res.json()) as [string, string[]];
        return list;
      } catch {
        return [];
      }
    }),
  );
  return [...new Set(results.flat().map((s) => s.toLowerCase().trim()))].filter((s) => s && !/\bwells?\b/.test(s));
}

/** Adds up to 20 new keywords to the plan from real Google searches; returns how many. */
export async function buildPlan(): Promise<number> {
  const [searches, facts, existing, posts] = await Promise.all([
    googleSuggestions(),
    siteFacts(),
    db().from("blog_keywords").select("keyword"),
    db().from("blog_posts").select("keyword, title"),
  ]);
  const covered = [
    ...((existing.data ?? []) as { keyword: string }[]).map((k) => k.keyword),
    ...((posts.data ?? []) as { keyword: string; title: string | null }[]).map((p) => p.title ?? p.keyword),
  ];
  const { keywords } = await planKeywords({ searches: searches.length ? searches : SEEDS, covered, facts });

  const known = new Set(covered.map((c) => c.toLowerCase().trim()));
  const fresh = keywords
    .map((k) => ({ ...k, keyword: k.keyword.toLowerCase().trim() }))
    .filter((k) => k.keyword && !known.has(k.keyword) && !/\bwells?\b/.test(k.keyword));
  // One at a time: a keyword someone just added by hand is skipped, not an error.
  let added = 0;
  for (const k of fresh) {
    const { error } = await db()
      .from("blog_keywords")
      .insert({ keyword: k.keyword, angle: k.angle, priority: Math.max(1, Math.min(100, k.priority)), source: "plan" });
    if (!error) added++;
    else if (error.code !== "23505") throw new Error(error.message);
  }
  return added;
}

export async function addKeyword(keyword: string, angle: string) {
  const clean = keyword.trim().toLowerCase();
  if (!clean) throw new UserError("Type the keyword to write about.");
  if (/\bwells?\b/.test(clean)) throw new UserError("The website doesn't cover wells or well water.");
  const { error } = await db().from("blog_keywords").insert({ keyword: clean, angle: angle.trim() || null, priority: 90, source: "manual" });
  if (error?.code === "23505") throw new UserError("That keyword is already in the plan or was already written.");
  if (error) throw new Error(error.message);
}

export async function skipKeyword(id: string) {
  unwrap(await db().from("blog_keywords").update({ status: "skipped" }).eq("id", id));
}

// ─── Writing, one step per run ──────────────────────────────────────────────

async function addCost(id: string, cents: number) {
  const { data } = await db().from("blog_posts").select("cost_cents").eq("id", id).single();
  await db().from("blog_posts").update({ cost_cents: Number(data?.cost_cents ?? 0) + cents }).eq("id", id);
}

async function fail(id: string, err: unknown): Promise<never> {
  const message = err instanceof UserError ? err.message : "Something went wrong. Try again.";
  console.error("Blog writer failed", id, err);
  await db().from("blog_posts").update({ status: "failed", error: message }).eq("id", id);
  throw err instanceof UserError ? err : new UserError(message);
}

/** Step 1: takes the next keyword in the plan (building a plan when it runs low) and researches it. */
export async function researchNext(keywordId?: string): Promise<string> {
  let next = keywordId
    ? unwrap(await db().from("blog_keywords").select("*").eq("id", keywordId).eq("status", "queued").maybeSingle())
    : null;
  if (!next) {
    const queued = await listKeywords();
    if (queued.length === 0) await buildPlan();
    next = unwrap(
      await db().from("blog_keywords").select("*").eq("status", "queued").order("priority", { ascending: false }).order("created_at").limit(1).maybeSingle(),
    );
  }
  if (!next) throw new UserError("There are no keywords in the plan. Add one or build a plan first.");
  const keyword = next as { id: string; keyword: string; angle: string | null };

  unwrap(await db().from("blog_keywords").update({ status: "used", used_at: new Date().toISOString() }).eq("id", keyword.id));
  const post = unwrap(
    await db().from("blog_posts").insert({ keyword_id: keyword.id, keyword: keyword.keyword, status: "researching" }).select("id").single(),
  ) as { id: string };
  await runResearch(post.id, keyword.keyword, keyword.angle);
  return post.id;
}

async function runResearch(id: string, keyword: string, angle: string | null) {
  try {
    const result = await research({ keyword, angle });
    unwrap(await db().from("blog_posts").update({ status: "drafting", research: result.brief, sources: result.sources, error: null }).eq("id", id));
    await addCost(id, result.cents);
  } catch (err) {
    await fail(id, err);
  }
}

/** Step 2: writes the article for a researched post and leaves it as a draft for approval. */
export async function writePost(id: string): Promise<void> {
  const { data } = await db().from("blog_posts").select("*, keyword_row:blog_keywords(angle)").eq("id", id).maybeSingle();
  const row = data as (PostRow & { keyword_row: { angle: string | null } | null }) | null;
  if (!row) throw new UserError("That post no longer exists.");
  if (!row.research) throw new UserError("This post hasn't been researched yet.");

  unwrap(await db().from("blog_posts").update({ status: "drafting", error: null }).eq("id", id));
  try {
    const [facts, published] = await Promise.all([siteFacts(), listPublished()]);
    const { article, cents } = await write({
      keyword: row.keyword,
      angle: row.keyword_row?.angle ?? null,
      brief: row.research,
      sources: row.sources ?? [],
      facts,
      posts: published.map((p) => ({ title: p.title, slug: p.slug })),
    });
    unwrap(
      await db()
        .from("blog_posts")
        .update({
          status: "draft",
          title: article.title.trim(),
          slug: await uniqueSlug(article.slug || article.title, id),
          meta_description: article.metaDescription.trim(),
          excerpt: article.excerpt.trim(),
          body_md: article.bodyMarkdown.trim(),
          faq: article.faq,
        })
        .eq("id", id),
    );
    await addCost(id, cents);
  } catch (err) {
    await fail(id, err);
  }
}

/** Tries a failed post again from where it stopped. */
export async function retryPost(id: string) {
  const { data } = await db().from("blog_posts").select("*, keyword_row:blog_keywords(angle)").eq("id", id).maybeSingle();
  const row = data as (PostRow & { keyword_row: { angle: string | null } | null }) | null;
  if (!row) throw new UserError("That post no longer exists.");
  if (row.research) return writePost(id);
  unwrap(await db().from("blog_posts").update({ status: "researching", error: null }).eq("id", id));
  await runResearch(id, row.keyword, row.keyword_row?.angle ?? null);
  return writePost(id);
}

/**
 * The cron's job, one step per run so each fits in a serverless function:
 * write a post that's been researched, otherwise research the next keyword.
 */
export async function advance(): Promise<string> {
  // A run that died midway (timeout) leaves a post stuck; let it be retried by hand.
  const stuckBefore = new Date(Date.now() - 15 * 60_000).toISOString();
  await db()
    .from("blog_posts")
    .update({ status: "failed", error: "The writer stopped partway through. Try again." })
    .in("status", ["researching"])
    .lt("updated_at", stuckBefore);

  const { data: ready } = await db().from("blog_posts").select("id").eq("status", "drafting").order("created_at").limit(1).maybeSingle();
  if (ready) {
    await writePost(ready.id);
    return `wrote ${ready.id}`;
  }
  const id = await researchNext();
  return `researched ${id}`;
}

// ─── Editing and publishing ─────────────────────────────────────────────────

async function uniqueSlug(text: string, id: string): Promise<string> {
  const base = slugify(text) || "article";
  for (let n = 1; n < 50; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    const { data } = await db().from("blog_posts").select("id").eq("slug", slug).neq("id", id).maybeSingle();
    if (!data) return slug;
  }
  return `${base}-${id.slice(0, 6)}`;
}

export type PostChanges = { title: string; slug: string; metaDescription: string; excerpt: string; bodyMd: string; faq: FaqItem[] };

export async function savePost(id: string, changes: PostChanges) {
  const post = await getPost(id);
  if (!post) throw new UserError("That post no longer exists.");
  if (!changes.title.trim()) throw new UserError("Give the article a title.");
  if (!changes.bodyMd.trim()) throw new UserError("The article is empty.");
  const slug = slugify(changes.slug || changes.title);
  if (!slug) throw new UserError("Enter a web address for the article.");
  const { data: taken } = await db().from("blog_posts").select("id").eq("slug", slug).neq("id", id).maybeSingle();
  if (taken) throw new UserError("Another article already uses that web address.");

  unwrap(
    await db()
      .from("blog_posts")
      .update({
        title: changes.title.trim(),
        slug,
        meta_description: changes.metaDescription.trim(),
        excerpt: changes.excerpt.trim(),
        body_md: changes.bodyMd.trim(),
        faq: changes.faq.filter((f) => f.question.trim() && f.answer.trim()),
      })
      .eq("id", id),
  );
  if (post.status === "published") await refreshWebsite();
}

export async function publishPost(id: string): Promise<string | null> {
  const post = await getPost(id);
  if (!post || !post.title || !post.bodyMd || !post.slug) throw new UserError("Only a finished draft can be published.");
  unwrap(await db().from("blog_posts").update({ status: "published", published_at: post.publishedAt ?? new Date().toISOString() }).eq("id", id));
  return refreshWebsite();
}

export async function unpublishPost(id: string): Promise<string | null> {
  unwrap(await db().from("blog_posts").update({ status: "draft" }).eq("id", id).eq("status", "published"));
  return refreshWebsite();
}

export async function deletePost(id: string): Promise<string | null> {
  const post = await getPost(id);
  unwrap(await db().from("blog_posts").delete().eq("id", id));
  return post?.status === "published" ? refreshWebsite() : null;
}

/** Tells the website to drop its cached copy of the blog. Returns a warning when it couldn't. */
async function refreshWebsite(): Promise<string | null> {
  const site = (process.env.WEBSITE_URL?.trim() || "https://letsgoh2o.com").replace(/\/$/, "");
  const secret = process.env.INTAKE_SECRET?.trim();
  if (!secret) return "Saved, but the website couldn't be told (INTAKE_SECRET isn't set). It updates within an hour.";
  try {
    const res = await fetch(`${site}/api/revalidate`, { method: "POST", headers: { Authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(8000) });
    if (res.ok) return null;
  } catch {
    // falls through
  }
  return "Saved, but the website didn't answer. It updates on its own within an hour.";
}
