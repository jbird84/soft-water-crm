"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { seoChecks, wordCount, type BlogPost, type FaqItem } from "@/lib/blog";
import { renderMarkdown } from "@/lib/markdown";
import { deletePostAction, publishPostAction, retryPostAction, savePostAction, unpublishPostAction } from "@/modules/blog/actions";
import { Button } from "@/ui/Button";
import { Field, FormError, Input, Textarea } from "@/ui/Field";
import { Card, CardHeader } from "@/ui/Page";

const SITE = "https://letsgoh2o.com";

/** Read, edit and publish one article. Changes to a live article go live when saved. */
export function PostEditor({ post }: { post: BlogPost }) {
  const router = useRouter();
  const [title, setTitle] = useState(post.title ?? "");
  const [slug, setSlug] = useState(post.slug ?? "");
  const [meta, setMeta] = useState(post.metaDescription ?? "");
  const [excerpt, setExcerpt] = useState(post.excerpt ?? "");
  const [body, setBody] = useState(post.bodyMd ?? "");
  const [faq, setFaq] = useState<FaqItem[]>(post.faq);
  const [tab, setTab] = useState<"preview" | "edit">("preview");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const live = post.status === "published";
  const changed =
    title !== (post.title ?? "") ||
    slug !== (post.slug ?? "") ||
    meta !== (post.metaDescription ?? "") ||
    excerpt !== (post.excerpt ?? "") ||
    body !== (post.bodyMd ?? "") ||
    JSON.stringify(faq) !== JSON.stringify(post.faq);
  const { score, checks } = seoChecks({ keyword: post.keyword, title, metaDescription: meta, slug, bodyMd: body, faq });
  const html = useMemo(() => renderMarkdown(body), [body]);

  const run = (action: () => Promise<{ ok: true; data?: unknown } | { ok: false; error: string }>, done?: string) =>
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        setNotice(null);
        return setError(result.error);
      }
      setError(null);
      setNotice(typeof result.data === "string" ? result.data : (done ?? null));
      router.refresh();
    });
  const save = () => savePostAction(post.id, { title, slug, metaDescription: meta, excerpt, bodyMd: body, faq });

  // Not written yet: researching, writing, or failed before there was an article.
  if (!post.bodyMd) {
    return (
      <Card>
        <div className="space-y-3 p-5">
          {post.status === "failed" ? (
            <>
              <p className="text-sm text-danger">{post.error ?? "The writer stopped."}</p>
              <div className="flex gap-2">
                <Button disabled={pending} onClick={() => run(() => retryPostAction(post.id), "Done.")}>
                  {pending ? "Working… (1–3 minutes)" : "Try again"}
                </Button>
                <Button variant="ghost" disabled={pending} onClick={() => run(() => deletePostAction(post.id).then((r) => (r.ok && router.push("/blog"), r)))}>
                  Discard
                </Button>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted">
              {post.status === "researching" ? "Researching this keyword…" : "Researched. The article is being written, or will be on the next run."} This page
              updates on its own.
            </p>
          )}
          <FormError message={error} />
        </div>
      </Card>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="min-w-0 space-y-6">
        <Card>
          <CardHeader title="Search listing" />
          <div className="grid gap-4 p-5">
            <Field label={`Title (${title.length} characters, aim for 30–60)`}>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} />
            </Field>
            <Field label={`Meta description (${meta.length} characters, aim for 120–160)`} hint="The gray text under the title on Google.">
              <Textarea value={meta} onChange={(e) => setMeta(e.target.value)} className="min-h-16" />
            </Field>
            <Field label="Web address">
              <div className="flex items-center gap-1 text-sm text-muted">
                <span className="shrink-0">{SITE}/blog/</span>
                <Input value={slug} onChange={(e) => setSlug(e.target.value)} />
              </div>
            </Field>
            <Field label="Summary" hint="Shown on the blog's list page.">
              <Textarea value={excerpt} onChange={(e) => setExcerpt(e.target.value)} className="min-h-16" />
            </Field>
            <div className="rounded-lg border border-border bg-surface-muted p-4">
              <p className="text-xs text-muted">How it looks on Google</p>
              <p className="mt-1 text-xs text-body">letsgoh2o.com › blog › {slug}</p>
              <p className="text-lg leading-snug text-[#1a0dab]">{title || "Title"}</p>
              <p className="text-sm text-body">{meta || "Meta description"}</p>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader
            title={`Article (${wordCount(body).toLocaleString()} words)`}
            actions={
              <div className="flex gap-1 rounded-lg bg-surface-muted p-1 text-sm">
                {(["preview", "edit"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTab(t)}
                    className={`rounded-md px-3 py-1 font-medium ${tab === t ? "bg-surface text-ink shadow-sm" : "text-muted"}`}
                  >
                    {t === "preview" ? "Preview" : "Edit"}
                  </button>
                ))}
              </div>
            }
          />
          <div className="p-5">
            <h1 className="mb-4 text-2xl font-semibold text-ink">{title}</h1>
            {tab === "preview" ? (
              <div className="article" dangerouslySetInnerHTML={{ __html: html }} />
            ) : (
              <>
                <p className="mb-2 text-xs text-muted">
                  Markdown: ## for a section, ### for a sub-point, **bold**, - for a list, [words](/order) for a link.
                </p>
                <Textarea value={body} onChange={(e) => setBody(e.target.value)} className="min-h-[36rem] font-mono text-sm leading-relaxed" />
              </>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title={`Questions and answers (${faq.length})`}
            actions={
              <Button size="sm" variant="secondary" onClick={() => setFaq([...faq, { question: "", answer: "" }])}>
                Add one
              </Button>
            }
          />
          <div className="space-y-4 p-5">
            {faq.length === 0 && <p className="text-sm text-muted">No questions. Google can show these right in the search results.</p>}
            {faq.map((item, i) => (
              <div key={i} className="space-y-2 rounded-lg border border-border p-3">
                <Input
                  value={item.question}
                  placeholder="Question"
                  onChange={(e) => setFaq(faq.map((f, j) => (j === i ? { ...f, question: e.target.value } : f)))}
                />
                <Textarea
                  value={item.answer}
                  placeholder="Answer"
                  onChange={(e) => setFaq(faq.map((f, j) => (j === i ? { ...f, answer: e.target.value } : f)))}
                  className="min-h-16"
                />
                <button type="button" className="text-xs text-danger underline" onClick={() => setFaq(faq.filter((_, j) => j !== i))}>
                  Remove
                </button>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="space-y-6 lg:sticky lg:top-6 lg:self-start">
        <Card>
          <div className="space-y-3 p-5">
            {live ? (
              <>
                <p className="text-sm text-body">
                  Live at{" "}
                  <a href={`${SITE}/blog/${post.slug}`} target="_blank" rel="noreferrer" className="font-medium text-brand-strong underline">
                    letsgoh2o.com/blog/{post.slug}
                  </a>
                </p>
                <Button className="w-full" disabled={pending || !changed} onClick={() => run(save, "Saved. The website shows it within a minute.")}>
                  Save changes
                </Button>
                <Button
                  className="w-full"
                  variant="secondary"
                  disabled={pending}
                  onClick={() => confirm("Take this article off the website?") && run(() => unpublishPostAction(post.id), "Taken off the website.")}
                >
                  Unpublish
                </Button>
              </>
            ) : (
              <>
                <Button
                  className="w-full"
                  disabled={pending}
                  onClick={() =>
                    run(async () => {
                      if (changed) {
                        const saved = await save();
                        if (!saved.ok) return saved;
                      }
                      return publishPostAction(post.id);
                    }, "Published. It's on letsgoh2o.com/blog now.")
                  }
                >
                  {pending ? "Working…" : "Publish to website"}
                </Button>
                <Button className="w-full" variant="secondary" disabled={pending || !changed} onClick={() => run(save, "Saved.")}>
                  Save draft
                </Button>
              </>
            )}
            <Button
              className="w-full"
              variant="ghost"
              disabled={pending}
              onClick={() =>
                confirm(live ? "Delete this article and take it off the website?" : "Delete this draft?") &&
                run(() => deletePostAction(post.id).then((r) => (r.ok && router.push("/blog"), r)))
              }
            >
              Delete
            </Button>
            {notice && <p className="text-sm text-brand-strong">{notice}</p>}
            <FormError message={error} />
          </div>
        </Card>

        <Card>
          <CardHeader title={`SEO score: ${score}/100`} />
          <ul className="space-y-1.5 p-5 text-sm">
            {checks.map((c) => (
              <li key={c.label} className={`flex gap-2 ${c.pass ? "text-body" : "text-danger"}`}>
                <span aria-hidden="true">{c.pass ? "✓" : "✕"}</span>
                {c.label}
              </li>
            ))}
          </ul>
          <p className="border-t border-border px-5 py-3 text-xs text-muted">Keyword: {post.keyword}</p>
        </Card>

        {post.sources.length > 0 && (
          <Card>
            <CardHeader title="Research sources" />
            <ul className="space-y-2 p-5 text-sm">
              {post.sources.map((s) => (
                <li key={s.url}>
                  <a href={s.url} target="_blank" rel="noreferrer" className="text-brand-strong underline">
                    {s.title || s.url}
                  </a>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}
