"use client";

import { useRouter } from "next/navigation";
import { useChanges } from "@/lib/useChanges";

/** Keeps every CRM page current: reloads its data when anyone saves something. */
export function LiveRefresh() {
  const router = useRouter();
  useChanges(() => router.refresh());
  return null;
}
