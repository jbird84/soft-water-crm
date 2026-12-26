/**
 * Blog posts for letsgoh2o.com, shared by the CRM's editor (browser) and
 * the blog writer (server). The SEO checklist here is what the editor's
 * score shows, and what the writer is told to meet.
 */

export type BlogStatus = "researching" | "drafting" | "draft" | "published" | "failed";
export type FaqItem = { question: string; answer: string };
export type Source = { title: string; url: string };

export type BlogPost = {
  id: string;
  keyword: string;
  status: BlogStatus;
  slug: string | null;
  title: string | null;
  metaDescription: string | null;
  excerpt: string | null;
  bodyMd: string | null;
  faq: FaqItem[];
  sources: Source[];
  hasResearch: boolean;
  error: string | null;
  costCents: number;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
};

export type BlogKeyword = {
  id: string;
  keyword: string;
  angle: string | null;
  priority: number;
  source: "plan" | "manual";
  createdAt: string;
};

/** Topics the website must never bring up, and the business has no phone line. */
export const BANNED = [/\bwell[- ]water\b/i, /\bprivate wells?\b/i, /\bwells\b/i, /\bwell (?:pumps?|owners?|systems?|tests?|testing)\b/i];
const PHONE = /\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/;

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 70)
    .replace(/-$/, "");
}

export const wordCount = (md: string) => md.replace(/[#*_>`|[\]()-]/g, " ").split(/\s+/).filter(Boolean).length;

/** True when each meaningful word of the keyword shows up in the text. */
function mentions(text: string, keyword: string): boolean {
  const haystack = text.toLowerCase();
  const words = keyword.toLowerCase().split(/\s+/).filter((w) => w.length > 2 && !["the", "and", "for", "you", "your", "how", "what", "does"].includes(w));
  return words.length > 0 && words.every((w) => haystack.includes(w.replace(/s$/, "")));
}

export type SeoCheck = { label: string; pass: boolean };

/** The editor's checklist; the score is the share that pass. */
export function seoChecks(post: Pick<BlogPost, "keyword" | "title" | "metaDescription" | "slug" | "bodyMd" | "faq">): { score: number; checks: SeoCheck[] } {
  const title = post.title ?? "";
  const meta = post.metaDescription ?? "";
  const body = post.bodyMd ?? "";
  const h2s = body.match(/^## .+$/gm) ?? [];
  const headings = body.match(/^#{2,3} .+$/gm) ?? [];
  const firstWords = body.split(/\s+/).slice(0, 120).join(" ");
  const everything = [title, meta, body, ...post.faq.flatMap((f) => [f.question, f.answer])].join("\n");

  const checks: SeoCheck[] = [
    { label: "Title is 30–60 characters", pass: title.length >= 30 && title.length <= 60 },
    { label: "Keyword is in the title", pass: mentions(title, post.keyword) },
    { label: "Meta description is 120–160 characters", pass: meta.length >= 120 && meta.length <= 160 },
    { label: "Keyword is in the meta description", pass: mentions(meta, post.keyword) },
    { label: "Keyword is in the first 100 words", pass: mentions(firstWords, post.keyword) },
    { label: "Keyword is in a heading", pass: headings.some((h) => mentions(h, post.keyword)) },
    { label: "At least 1,000 words", pass: wordCount(body) >= 1000 },
    { label: "At least 3 sections", pass: h2s.length >= 3 },
    { label: "Links to Get Started (/order)", pass: /\]\((?:https:\/\/letsgoh2o\.com)?\/order[^)]*\)/i.test(body) },
    { label: "Links to another page on the site", pass: /\]\((?:https:\/\/letsgoh2o\.com)?\/(?:system|blog\/)[^)]*\)/i.test(body) },
    { label: "Cites an outside source", pass: /\]\(https?:\/\/(?!letsgoh2o\.com)[^)]+\)/i.test(body) },
    { label: "Has 3 or more FAQs", pass: post.faq.length >= 3 },
    { label: "Short, clean web address", pass: Boolean(post.slug && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(post.slug) && post.slug.length <= 60) },
    { label: "No phone numbers or banned topics", pass: !PHONE.test(everything) && !BANNED.some((r) => r.test(everything)) },
  ];
  return { score: Math.round((checks.filter((c) => c.pass).length / checks.length) * 100), checks };
}
