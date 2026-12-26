import { Marked } from "marked";

/**
 * Markdown to HTML for blog articles (the CRM's preview; the website has a
 * copy). Raw HTML in the text is shown as text, never run, since articles
 * come from the AI.
 */
const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const md = new Marked({
  gfm: true,
  renderer: {
    html: ({ text }) => escapeHtml(text),
  },
});

export function renderMarkdown(text: string): string {
  return md.parse(text, { async: false });
}
