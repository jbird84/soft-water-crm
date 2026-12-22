import type { Metadata } from "next";
import Image from "next/image";

export const metadata: Metadata = { title: "Payment received" };

/** Where customers land after paying a balance link. Public. */
export default function PaidPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-sidebar px-4">
      <div className="max-w-sm rounded-2xl bg-surface p-8 text-center shadow-xl">
        <Image src="/logo.png" alt="Soft Water Pros" width={600} height={354} className="mx-auto mb-6 h-16 w-auto" />
        <h1 className="text-xl font-semibold text-ink">Payment received. Thank you!</h1>
        <p className="mt-2 text-sm text-muted">Your receipt is on its way to your email.</p>
      </div>
    </main>
  );
}
