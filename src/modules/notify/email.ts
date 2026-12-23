import "server-only";
import { optionalEnv } from "@/lib/server/env";

export type Email = { to: string; subject: string; html: string; text: string };

const DEFAULT_FROM = "Soft Water Pros <jobs@send.letsgoh2o.com>";

/** Whether email is set up (RESEND_API_KEY in Vercel). */
export const emailReady = () => Boolean(optionalEnv("RESEND_API_KEY"));

/**
 * Sends one email through Resend. Throws when email isn't set up or Resend
 * refuses it, so the caller decides whether that matters.
 */
export async function sendEmail(email: Email): Promise<void> {
  const key = optionalEnv("RESEND_API_KEY");
  if (!key) throw new Error("Email isn't set up yet (RESEND_API_KEY is missing).");

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: optionalEnv("EMAIL_FROM") ?? DEFAULT_FROM, ...email }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * Wraps paragraphs in the plain, phone-friendly layout every email uses.
 * blocks are already-safe HTML; use text() for anything typed by a person.
 */
export function layout(title: string, blocks: string[], button?: { label: string; url: string }): string {
  return `<!doctype html><html><body style="margin:0;background:#f4f7f6;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1d2b27">
<div style="max-width:560px;margin:0 auto;padding:24px 16px">
<div style="background:#ffffff;border-radius:16px;padding:28px 24px">
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3">${escape(title)}</h1>
${blocks.join("\n")}
${button ? `<p style="margin:24px 0 8px"><a href="${escape(button.url)}" style="display:inline-block;background:#1f8a6a;color:#ffffff;text-decoration:none;font-weight:600;padding:14px 22px;border-radius:12px;font-size:16px">${escape(button.label)}</a></p>` : ""}
</div>
<p style="text-align:center;color:#6b7b76;font-size:12px;margin:16px 0 0">Soft Water Pros</p>
</div></body></html>`;
}

export const text = (s: string) => `<p style="margin:0 0 12px;font-size:16px;line-height:1.5">${escape(s)}</p>`;
export const html = (s: string) => `<p style="margin:0 0 12px;font-size:16px;line-height:1.5">${s}</p>`;
export { escape };
