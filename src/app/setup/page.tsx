import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { db } from "@/lib/server/db";
import { AuthShell } from "../login/AuthShell";
import { SetupForm } from "./SetupForm";

export const metadata: Metadata = { title: "Set up" };

/** First run: create the first admin. Gone for good once any user exists. */
export default function SetupPage() {
  return (
    <AuthShell title="Create the first admin" intro="This page only works once, before anyone has an account.">
      <Suspense>
        <SetupGate />
      </Suspense>
    </AuthShell>
  );
}

async function SetupGate() {
  await connection();
  const { count } = await db().from("crm_users").select("id", { count: "exact", head: true });
  if (count !== 0) redirect("/login");
  return <SetupForm />;
}
