import type { Metadata } from "next";
import Link from "next/link";
import { formatDateTime } from "@/lib/dates";
import { seoChecks, type BlogPost } from "@/lib/blog";
import { can } from "@/modules/auth/permissions";
import { requireViewer } from "@/modules/auth/viewer";
import { listKeywords, listPosts } from "@/modules/blog/service";
import { getSettings } from "@/modules/settings/service";
import { Badge, Card, CardHeader, EmptyState, PageHeader } from "@/ui/Page";
import { AddKeywordForm, BuildPlanButton, KeywordRow, WriteNowButton } from "./BlogControls";

export const metadata: Metadata = { title: "Blog" };
// "Write one now" researches and writes from this page: give it time.
export const maxDuration = 300;

const STATUS: Record<BlogPost["status"], { label: string; color: string }> = {
  researching: { label: "Researching", color: "#5b8def" },
  drafting: { label: "Writing", color: "#5b8def" },
  draft: { label: "Needs review", color: "#d9822b" },
  published: { label: "Live", color: "#3f7f6c" },
  failed: { label: "Failed", color: "#b42318" },
};

export default async function BlogPage() {
  const viewer = await requireViewer();
  if (!can(viewer, "blog.manage")) {
    return (
      <>
        <PageHeader title="Blog" />
        <EmptyState title="Admins only">Only an admin can manage the website&apos;s blog.</EmptyState>
      </>
    );
  }

  const [posts, keywords, { time_zone }] = await Promise.all([listPosts(), listKeywords(), getSettings()]);
  const review = posts.filter((p) => p.status !== "published");
  const live = posts.filter((p) => p.status === "published");
  const spent = posts.reduce((sum, p) => sum + p.costCents, 0);
  const ready = Boolean(process.env.ANTHROPIC_API_KEY?.trim());

  return (
    <>
      <PageHeader
        title="Blog"
        description="Articles for letsgoh2o.com/blog. Every Monday, Wednesday and Friday the writer researches the next keyword in the plan and drafts an article. Nothing goes live until you publish it."
        actions={ready && <WriteNowButton />}
      />

      {!ready && (
        <p className="mb-6 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning">
          The writer isn&apos;t switched on yet: add ANTHROPIC_API_KEY to the CRM&apos;s settings in Vercel and redeploy.
        </p>
      )}

      <div className="space-y-6">
        <Card>
          <CardHeader title={`Drafts (${review.length})`} />
          {review.length === 0 ? (
            <p className="px-5 py-4 text-sm text-muted">No drafts waiting. The next one is written on the next Monday, Wednesday or Friday.</p>
          ) : (
            <PostList posts={review} timeZone={time_zone} />
          )}
        </Card>

        <Card>
          <CardHeader title={`Live on the website (${live.length})`} />
          {live.length === 0 ? (
            <p className="px-5 py-4 text-sm text-muted">Nothing published yet.</p>
          ) : (
            <PostList posts={live} timeZone={time_zone} />
          )}
        </Card>

        <Card>
          <CardHeader title={`Keyword plan (${keywords.length})`} actions={ready && <BuildPlanButton />} />
          <div className="border-b border-border px-5 py-4">
            <p className="mb-3 text-sm text-muted">
              Real Google searches, picked for people close to buying, highest priority first. The writer takes the top one each time and finds more when the
              list runs out.
            </p>
            <AddKeywordForm />
          </div>
          {keywords.length === 0 ? (
            <p className="px-5 py-4 text-sm text-muted">The plan is empty. Click Find more keywords, or add one above.</p>
          ) : (
            <ul className="divide-y divide-border">
              {keywords.map((k, i) => (
                <KeywordRow key={k.id} keyword={k} first={i === 0} />
              ))}
            </ul>
          )}
        </Card>

        <p className="text-sm text-muted">AI cost so far: ${(spent / 100).toFixed(2)} for {posts.length} article{posts.length === 1 ? "" : "s"}.</p>
      </div>
    </>
  );
}

function PostList({ posts, timeZone }: { posts: BlogPost[]; timeZone: string }) {
  return (
    <ul className="divide-y divide-border">
      {posts.map((post) => {
        const status = STATUS[post.status];
        const score = post.bodyMd ? seoChecks(post).score : null;
        return (
          <li key={post.id}>
            <Link href={`/blog/${post.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 hover:bg-surface-muted">
              <span className="min-w-0">
                <span className="block font-medium text-ink">{post.title ?? post.keyword}</span>
                <span className="block text-sm text-muted">
                  Keyword: {post.keyword} · {formatDateTime(post.publishedAt ?? post.createdAt, timeZone)}
                </span>
                {post.status === "failed" && post.error && <span className="block text-sm text-danger">{post.error}</span>}
              </span>
              <span className="flex items-center gap-2">
                {score !== null && <Badge color={score >= 85 ? "#3f7f6c" : score >= 65 ? "#d9822b" : "#b42318"}>SEO {score}</Badge>}
                <Badge color={status.color}>{status.label}</Badge>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
