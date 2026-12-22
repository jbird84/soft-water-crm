import Image from "next/image";
import type { ReactNode } from "react";

/** The centered card used by the sign-in and first-run setup pages. */
export function AuthShell({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-sidebar px-4 py-12">
      <div className="w-full max-w-sm">
        <Image src="/logo.png" alt="Soft Water Pros" width={600} height={354} priority className="mx-auto mb-8 h-24 w-auto" />
        <div className="rounded-2xl bg-surface p-6 shadow-xl">
          <h1 className="text-xl font-semibold text-ink">{title}</h1>
          {intro && <p className="mt-1 text-sm text-muted">{intro}</p>}
          <div className="mt-5">{children}</div>
        </div>
      </div>
    </main>
  );
}
