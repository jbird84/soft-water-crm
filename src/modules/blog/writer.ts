import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { BetaMessage, MessageCreateParamsNonStreaming } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { UserError } from "@/lib/result";
import type { FaqItem, Source } from "@/lib/blog";

/**
 * The three AI steps behind the blog, all on Claude:
 *   planKeywords: real Google searches in, a prioritized list of article ideas out
 *   research:     searches the web for one keyword and writes a research brief
 *   write:        turns the brief into a finished article (JSON)
 * Each step is its own request so it fits in one serverless run.
 */

const MODEL = "claude-opus-5-5";

/** Opus 5.5 rates, in cents: $4 / $20 per million tokens, cache writes $5 and reads $0.20, $10 per 1,000 searches. */
function costCents(m: BetaMessage): number {
  const u = m.usage;
  return (
    (u.input_tokens * 400 +
      u.output_tokens * 2000 +
      (u.cache_creation_input_tokens ?? 0) * 500 +
      (u.cache_read_input_tokens ?? 0) * 20) /
      1_000_000 +
    (u.server_tool_use?.web_search_requests ?? 0) * 1
  );
}

let client: Anthropic | null = null;
function claude(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY?.trim()) {
    throw new UserError("The blog writer isn't set up yet. Add ANTHROPIC_API_KEY in Vercel, then redeploy.");
  }
  return (client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY.trim() }));
}

type Request = Omit<MessageCreateParamsNonStreaming, "model" | "stream">;

/** One request, streamed so long articles don't time out; resumes a paused web-search turn. */
async function ask(params: Request): Promise<{ message: BetaMessage; cents: number }> {
  let messages = params.messages;
  let cents = 0;
  for (let turn = 0; turn < 4; turn++) {
    const message = await claude()
      .beta.messages.stream({
        ...params,
        messages,
        model: MODEL,
        // A declined request is retried on another model instead of failing.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      })
      .finalMessage();
    cents += costCents(message);
    if (message.stop_reason === "refusal") throw new UserError("The AI declined to write about this keyword. Skip it and try another.");
    if (message.stop_reason === "max_tokens") throw new UserError("The article ran too long and was cut off. Try again.");
    if (message.stop_reason !== "pause_turn") return { message, cents };
    messages = [...messages, { role: "assistant", content: message.content }];
  }
  throw new UserError("The research took too long. Try again.");
}

const text = (m: BetaMessage) =>
  m.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();

function json<T>(m: BetaMessage): T {
  try {
    return JSON.parse(text(m)) as T;
  } catch {
    throw new UserError("The AI's answer came back garbled. Try again.");
  }
}

// ─── Brand ──────────────────────────────────────────────────────────────────

/** The website's own facts (prices, FAQ, pages) from its llms.txt, so articles never disagree with it. */
export async function siteFacts(): Promise<string> {
  const site = (process.env.WEBSITE_URL?.trim() || "https://letsgoh2o.com").replace(/\/$/, "");
  const res = await fetch(`${site}/llms.txt`, { cache: "no-store" });
  if (!res.ok) throw new UserError("Couldn't read the website's facts (letsgoh2o.com/llms.txt). Try again in a minute.");
  return res.text();
}

const RULES = `Rules that are never broken:
- Never mention wells, well water, private wells, well pumps or anything about well owners. Write only about homes on city or municipal water.
- Never give, invent or mention a phone number, and never say "call us". Questions go to the email in the facts; ordering is "Click Get Started".
- Never promise how soon an install can happen, and never say the balance is due at the install.
- Prices only exactly as in the facts. Never make up discounts, warranties, guarantees, brands or certifications.
- They install nationwide and are based in Missouri. Never suggest they only serve one area.
- Don't name or knock competitors.
- Never give a reader a reason to doubt they need a softener or reverse osmosis. No "you may not need one", "if your water is fine, skip it", DIY or cheaper workarounds (pitchers, shower filters, vinegar, magnetic descalers), "test before you buy", or "talk to a plumber first". Answer "do I need" questions by showing the signs and costs of hard, untreated water and how treatment fixes them.
- Never invent statistics, studies or quotes. Every number comes from the research and links to its source.`;

const VOICE = `Voice: Soft Water Pros' brand is "Better water. No bull." Write like a straight-talking, friendly expert explaining it to a neighbor: plain words, short paragraphs (1–3 sentences), about an 8th-grade reading level, no hype, no filler intros ("In today's world…"), no emojis, no exclamation marks.`;

// ─── 1. The keyword plan ────────────────────────────────────────────────────

export type PlannedKeyword = { keyword: string; angle: string; priority: number };

export async function planKeywords(input: { searches: string[]; covered: string[]; facts: string }): Promise<{ keywords: PlannedKeyword[]; cents: number }> {
  const { message, cents } = await ask({
    max_tokens: 16000,
    output_config: {
      effort: "medium",
      format: {
        type: "json_schema",
        schema: {
          type: "object",
          additionalProperties: false,
          required: ["keywords"],
          properties: {
            keywords: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                required: ["keyword", "angle", "priority"],
                properties: {
                  keyword: { type: "string", description: "The exact search phrase to target, lowercase" },
                  angle: { type: "string", description: "One sentence: the article idea and who it's for" },
                  priority: { type: "integer", description: "1-100; higher means more likely to bring in a buyer soon" },
                },
              },
            },
          },
        },
      },
    },
    system: `You plan blog articles that bring paying customers to Soft Water Pros (letsgoh2o.com), which sells and installs whole-house water softeners and reverse osmosis drinking water systems.\n\nWhat the website says about the business:\n${input.facts}\n\n${RULES}`,
    messages: [
      {
        role: "user",
        content: `Here are real searches people type into Google (from Google's autocomplete):\n${input.searches.map((s) => `- ${s}`).join("\n")}\n\nAlready written or planned (don't repeat these or close variations):\n${input.covered.map((c) => `- ${c}`).join("\n") || "- nothing yet"}\n\nPick the 20 best keywords to write about next. Favor searches from people close to buying (costs, "do I need", comparisons, signs of hard water, install questions) over trivia, mix in a few easier long-tail questions we can rank for soon, and use the searcher's own wording. Skip anything about wells or well water, anything we don't sell, and brand names.`,
      },
    ],
  });
  const { keywords } = json<{ keywords: PlannedKeyword[] }>(message);
  return { keywords, cents };
}

// ─── 2. Research ────────────────────────────────────────────────────────────

export async function research(input: { keyword: string; angle: string | null }): Promise<{ brief: string; sources: Source[]; cents: number }> {
  const { message, cents } = await ask({
    max_tokens: 16000,
    output_config: { effort: "medium" },
    tools: [{ type: "web_search_20260209", name: "web_search", max_uses: 6 }],
    system: `You research blog articles for Soft Water Pros, a company that installs whole-house water softeners and reverse osmosis systems nationwide. Use web search to see what currently ranks and what's true, then write a research brief for the writer.\n\n${RULES}`,
    messages: [
      {
        role: "user",
        content: `Research the keyword "${input.keyword}"${input.angle ? ` (article idea: ${input.angle})` : ""}.\n\nSearch for it and closely related questions, and read the best results. Prefer government, university and water-industry sources for facts. Then write a brief with these sections:\n1. Search intent: who searches this and what they want to know.\n2. What the top results cover, and what they miss or get wrong (our chance to do better).\n3. Questions people also ask.\n4. Key facts: each with its number or detail and the exact source URL.\n5. A suggested outline with H2 headings phrased the way people search.\n\nPlain text, no preamble.`,
      },
    ],
  });

  const sources: Source[] = [];
  for (const block of message.content) {
    if (block.type !== "web_search_tool_result" || !Array.isArray(block.content)) continue;
    for (const r of block.content) {
      if (r.type === "web_search_result" && !sources.some((s) => s.url === r.url)) sources.push({ title: r.title, url: r.url });
    }
  }
  const brief = text(message);
  if (!brief) throw new UserError("The research came back empty. Try again.");
  return { brief, sources: sources.slice(0, 15), cents };
}

// ─── 3. Writing ─────────────────────────────────────────────────────────────

export type Article = { title: string; slug: string; metaDescription: string; excerpt: string; bodyMarkdown: string; faq: FaqItem[] };

export async function write(input: {
  keyword: string;
  angle: string | null;
  brief: string;
  sources: Source[];
  facts: string;
  posts: { title: string; slug: string }[];
}): Promise<{ article: Article; cents: number }> {
  const { message, cents } = await ask({
    max_tokens: 64000,
    output_config: {
      effort: "high",
      format: {
        type: "json_schema",
        schema: {
          type: "object",
          additionalProperties: false,
          required: ["title", "slug", "metaDescription", "excerpt", "bodyMarkdown", "faq"],
          properties: {
            title: { type: "string", description: "30-60 characters, includes the keyword, written to earn the click" },
            slug: { type: "string", description: "lowercase-words-with-hyphens, 3-6 words, includes the keyword" },
            metaDescription: { type: "string", description: "120-160 characters, includes the keyword, says what the reader gets" },
            excerpt: { type: "string", description: "1-2 sentences for the blog's list page" },
            bodyMarkdown: { type: "string", description: "The article in Markdown, without the title" },
            faq: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                required: ["question", "answer"],
                properties: { question: { type: "string" }, answer: { type: "string" } },
              },
            },
          },
        },
      },
    },
    system: `You write blog articles for Soft Water Pros (letsgoh2o.com) that rank on Google, get quoted by AI assistants like ChatGPT, and turn readers into customers.\n\nWhat the website says about the business (the only facts about Soft Water Pros you may use):\n${input.facts}\n\n${RULES}\n\n${VOICE}`,
    messages: [
      {
        role: "user",
        content: `Write the article for the keyword "${input.keyword}"${input.angle ? ` (idea: ${input.angle})` : ""}.

Research brief:
${input.brief}

Sources you may link to (link only to these, at most 3, the most trustworthy ones):
${input.sources.map((s) => `- ${s.title}: ${s.url}`).join("\n") || "- none"}

Pages on our site you can link to:
- /order : the order page. Link to it with the words "Get Started" at least twice: once in the middle and once at the end.
- /system : how a water softener and reverse osmosis work. Link to it where the article explains how they work.
${input.posts.map((p) => `- /blog/${p.slug} : ${p.title}`).join("\n")}
Link to 1-3 of our other articles when they fit naturally.

How to write it:
- Open with a 2-3 sentence direct answer to the search, using the keyword in the first sentence or two. AI assistants quote this part.
- 1,200-2,000 words. Use ## for sections (at least 4, phrased the way people search, with the keyword or a close variation in one of them) and ### for sub-points. No # heading; the title is shown above the article.
- Use a short list or a simple Markdown table where it makes things clearer.
- Explain how a softener or reverse osmosis solves the reader's problem, and what Soft Water Pros' flat price includes. Confident and helpful, never pushy.
- End with a short wrap-up and a "Get Started" link.
- FAQ: 3-5 more questions people ask that the article doesn't already answer as a section, each answered in 2-4 sentences. These are shown under the article and marked up for Google.
- Markdown links look like [words](/order) or [words](https://...). No raw HTML, no images.`,
      },
    ],
  });
  return { article: json<Article>(message), cents };
}
