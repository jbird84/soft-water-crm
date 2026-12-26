import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { can } from "@/modules/auth/permissions";
import { requireViewer } from "@/modules/auth/viewer";
import { getPost } from "@/modules/blog/service";
import { EmptyState, PageHeader } from "@/ui/Page";
import { PostEditor } from "./PostEditor";

export const metadata: Metadata = { title: "Article" };
// "Try again" researches and writes from this page: give it time.
export const maxDuration = 300;

export default async function BlogPostPage({ params }: PageProps<"/blog/[id]">) {
  const { id } = await params;
  const viewer = await requireViewer();
  if (!can(viewer, "blog.manage")) return <EmptyState title="Admins only">Only an admin can manage the website&apos;s blog.</EmptyState>;
  const post = await getPost(id);
  if (!post) notFound();

  return (
    <>
      <Link href="/blog" className="text-sm font-medium text-brand-strong hover:underline">
        ‹ Blog
      </Link>
      <div className="mt-3">
        <PageHeader title={post.title ?? post.keyword} description={`Keyword: ${post.keyword} · AI cost $${(post.costCents / 100).toFixed(2)}`} />
      </div>
      {/* Remount when it changes on the server (written, published), so the fields show the saved version. */}
      <PostEditor key={`${post.status}-${post.updatedAt}`} post={post} />
    </>
  );
}
