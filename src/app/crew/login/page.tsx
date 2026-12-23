import type { Metadata } from "next";
import { CrewLogin } from "./CrewLogin";

export const metadata: Metadata = { title: "Sign in" };

export default function CrewLoginPage() {
  return <CrewLogin />;
}
