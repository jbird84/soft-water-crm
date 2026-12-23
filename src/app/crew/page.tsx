import type { Metadata } from "next";
import { CrewApp } from "./CrewApp";

export const metadata: Metadata = { title: { absolute: "Soft Water Pros" } };

/**
 * The same page for every contractor, so the phone can keep it and open it
 * with no signal. Their jobs load from /api/crew/data; signed out, the
 * proxy and that API send them to /login (app/crew/login).
 */
export default function CrewPage() {
  return <CrewApp />;
}
