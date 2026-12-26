"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { BlogKeyword } from "@/lib/blog";
import { addKeywordAction, buildPlanAction, researchNowAction, skipKeywordAction, writeNowAction } from "@/modules/blog/actions";
import { Button } from "@/ui/Button";
import { Field, FormError, Input } from "@/ui/Field";

/**
 * "Write one now": the same two steps the schedule runs (research, then
 * writing), one request each so neither runs out of time. Opens the draft.
 */
export function WriteNowButton({ keywordId, label = "Write one now", size = "md" }: { keywordId?: string; label?: string; size?: "sm" | "md" }) {
  const router = useRouter();
  const [step, setStep] = useState<"idle" | "research" | "write">("idle");
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setError(null);
    setStep("research");
    const researched = await researchNowAction(keywordId);
    if (!researched.ok) {
      setStep("idle");
      return setError(researched.error);
    }
    setStep("write");
    const written = await writeNowAction(researched.data);
    setStep("idle");
    if (!written.ok) setError(written.error);
    router.push(`/blog/${researched.data}`);
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <Button size={size} onClick={run} disabled={step !== "idle"}>
        {step === "research" ? "Researching… (about a minute)" : step === "write" ? "Writing… (1–2 minutes)" : label}
      </Button>
      <FormError message={error} />
    </div>
  );
}

export function BuildPlanButton() {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-end gap-2">
      <Button
        variant="secondary"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setMessage(null);
            const result = await buildPlanAction();
            if (!result.ok) return setError(result.error);
            setError(null);
            setMessage(result.data ? `Added ${result.data} keyword${result.data === 1 ? "" : "s"}.` : "No new keywords found this time.");
          })
        }
      >
        {pending ? "Finding keywords… (about 30 seconds)" : "Find more keywords"}
      </Button>
      {message && <p className="text-sm text-brand-strong">{message}</p>}
      <FormError message={error} />
    </div>
  );
}

export function AddKeywordForm() {
  const [keyword, setKeyword] = useState("");
  const [angle, setAngle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="grid gap-3 sm:grid-cols-[1fr_1.5fr_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const result = await addKeywordAction(keyword, angle);
          if (!result.ok) return setError(result.error);
          setError(null);
          setKeyword("");
          setAngle("");
        });
      }}
    >
      <Field label="Keyword">
        <Input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="water softener cost" required />
      </Field>
      <Field label="Idea (optional)">
        <Input value={angle} onChange={(e) => setAngle(e.target.value)} placeholder="What it costs installed, and what's worth paying for" />
      </Field>
      <Button type="submit" variant="secondary" disabled={pending}>
        Add to plan
      </Button>
      <div className="sm:col-span-3">
        <FormError message={error} />
      </div>
    </form>
  );
}

export function KeywordRow({ keyword, first }: { keyword: BlogKeyword; first: boolean }) {
  const [pending, startTransition] = useTransition();
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
      <div className="min-w-0">
        <p className="font-medium text-ink">
          {keyword.keyword}
          {first && <span className="ml-2 rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand-strong">Next up</span>}
          {keyword.source === "manual" && <span className="ml-2 text-xs text-muted">added by hand</span>}
        </p>
        {keyword.angle && <p className="text-sm text-muted">{keyword.angle}</p>}
      </div>
      <div className="flex items-center gap-2">
        <WriteNowButton keywordId={keyword.id} label="Write this now" size="sm" />
        <Button
          size="sm"
          variant="ghost"
          disabled={pending}
          onClick={() => startTransition(async () => void (await skipKeywordAction(keyword.id)))}
        >
          Skip
        </Button>
      </div>
    </li>
  );
}
