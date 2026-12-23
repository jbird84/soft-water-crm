import "server-only";
import { UserError } from "@/lib/result";
import { emailReady, escape, html, layout, sendEmail, text } from "./email";
import { crewUrl } from "./jobs";

const box = (title: string, steps: string[]) =>
  `<div style="margin:16px 0;padding:16px;border:1px solid #dfe7e4;border-radius:12px">
<p style="margin:0 0 8px;font-size:17px;font-weight:700">${title}</p>
<ol style="margin:0;padding-left:22px;font-size:16px;line-height:1.6">${steps.map((s) => `<li style="margin-bottom:6px">${s}</li>`).join("")}</ol>
</div>`;

const IPHONE_STEPS = [
  "Open the link above in <strong>Safari</strong> (the blue compass app). It must be Safari.",
  "Tap the <strong>Share</strong> button: the square with an arrow pointing up, at the bottom of the screen (on some iPhones it's at the top, or under the <strong>•••</strong> button).",
  "Scroll down and tap <strong>Add to Home Screen</strong>.",
  "Tap <strong>Add</strong> in the top corner.",
  "Close Safari and open <strong>Soft Water Pros</strong> from your home screen.",
  "Sign in, then tap <strong>Turn on notifications</strong> and choose <strong>Allow</strong>.",
];

const ANDROID_STEPS = [
  "Open the link above in <strong>Chrome</strong>.",
  "Tap the <strong>⋮</strong> menu (three dots) in the top right corner.",
  "Tap <strong>Add to Home screen</strong> (it may say <strong>Install app</strong>).",
  "Tap <strong>Install</strong> or <strong>Add</strong>.",
  "Open <strong>Soft Water Pros</strong> from your home screen.",
  "Sign in, then tap <strong>Turn on notifications</strong> and choose <strong>Allow</strong>.",
];

/**
 * The email that gets a contractor set up: the app link, how to sign in,
 * and how to put the app on their home screen on iPhone and Android.
 */
export async function sendAppInvite(contractor: { name: string; email: string }) {
  if (!emailReady()) throw new UserError("Email isn't set up yet. Add RESEND_API_KEY in Vercel first.");
  const url = crewUrl();
  const first = contractor.name.split(" ")[0];
  const plain = (s: string) => s.replace(/<[^>]+>/g, "");

  await sendEmail({
    to: contractor.email,
    subject: "Your Soft Water Pros job app",
    html: layout(
      "Your Soft Water Pros job app",
      [
        text(`Hi ${first},`),
        text("You'll see your jobs, take job photos, and leave notes in this app."),
        html(
          `<strong>Sign in with:</strong><br>Email: ${escape(contractor.email)}<br>Password: the one the office gave you. You can change it in the app under Settings.`,
        ),
        html(`<a href="${escape(url)}" style="color:#1f8a6a;font-weight:600">${escape(url)}</a>`),
        `<div style="margin:20px 0;padding:14px 16px;background:#fff4e5;border-radius:12px;font-size:16px;line-height:1.5"><strong>Important:</strong> you <strong>must</strong> add the app to your home screen to get notifications about new jobs and changes. Follow the steps for your phone below.</div>`,
        box("iPhone", IPHONE_STEPS),
        box("Android", ANDROID_STEPS),
        text("Questions? Call the office."),
      ],
      { label: "Open the app", url },
    ),
    text: [
      `Hi ${first},`,
      "",
      "You'll see your jobs, take job photos, and leave notes in this app.",
      `Open it: ${url}`,
      `Sign in with your email (${contractor.email}) and the password the office gave you. You can change it in the app under Settings.`,
      "",
      "IMPORTANT: you MUST add the app to your home screen to get notifications about new jobs and changes.",
      "",
      "iPhone:",
      ...IPHONE_STEPS.map((s, i) => `${i + 1}. ${plain(s)}`),
      "",
      "Android:",
      ...ANDROID_STEPS.map((s, i) => `${i + 1}. ${plain(s)}`),
      "",
      "Questions? Call the office.",
    ].join("\n"),
  });
}
