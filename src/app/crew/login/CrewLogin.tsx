"use client";

import Image from "next/image";
import { useState } from "react";

export function CrewLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const field = "h-14 w-full rounded-2xl border-2 border-border-strong bg-surface px-4 text-lg text-ink focus:border-brand-strong focus:outline-none";

  return (
    <div className="flex min-h-dvh flex-col bg-sidebar px-5" style={{ paddingTop: "max(2.5rem, env(safe-area-inset-top))" }}>
      <div className="mx-auto w-full max-w-sm flex-1">
        <Image src="/logo.png" alt="Soft Water Pros" width={600} height={354} priority className="mx-auto mb-8 h-auto w-56" />
        <form
          className="rounded-3xl bg-surface p-6 shadow-xl"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError(null);
            try {
              const res = await fetch("/api/crew/session", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email, password }),
              });
              if (res.ok) {
                // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload: a fresh sign-in
                window.location.href = "/crew";
                return;
              }
              const body = (await res.json().catch(() => ({}))) as { error?: string };
              setError(body.error ?? "Couldn't sign in. Try again.");
            } catch {
              setError("No signal. Try again when you have service.");
            }
            setBusy(false);
          }}
        >
          <h1 className="text-2xl font-bold text-ink">Sign in</h1>
          <p className="mb-5 mt-1 text-base text-muted">Your jobs, photos and notes.</p>
          <label className="block">
            <span className="mb-1 block text-base font-semibold text-body">Email</span>
            <input
              type="email"
              autoComplete="username"
              inputMode="email"
              autoCapitalize="none"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={field}
              required
            />
          </label>
          <label className="mt-4 block">
            <span className="mb-1 block text-base font-semibold text-body">Password</span>
            <span className="relative block">
              <input
                type={show ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={`${field} pr-20`}
                required
              />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                className="absolute inset-y-0 right-2 my-auto h-10 rounded-xl px-3 text-base font-semibold text-brand-strong"
              >
                {show ? "Hide" : "Show"}
              </button>
            </span>
          </label>
          {error && <p className="mt-4 rounded-2xl bg-danger-soft p-3 text-base text-danger">{error}</p>}
          <button type="submit" disabled={busy} className="mt-5 h-14 w-full rounded-2xl bg-brand-strong text-lg font-bold text-white disabled:opacity-60">
            {busy ? "Signing in…" : "Sign in"}
          </button>
          <p className="mt-4 text-center text-sm text-muted">Forgot your password? Call the office.</p>
        </form>
      </div>
    </div>
  );
}
