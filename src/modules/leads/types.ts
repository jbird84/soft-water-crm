import type { JobType } from "@/lib/jobs";
import type { Role } from "../auth/permissions";
import { can } from "../auth/permissions";

export type LeadStatus = "open" | "follow_up" | "completed";

/** A lead as stored. Server-only: it carries every dollar amount. */
export type LeadRecord = {
  id: string;
  contactId: string;
  status: LeadStatus;
  stageId: string;
  position: number;
  title: string;
  totalCents: number;
  paidCents: number;
  discountCents: number;
  payMode: "deposit" | "full" | null;
  promoCode: string | null;
  installDate: string | null;
  installTime: string | null; // HH:MM:SS, start of the 4-hour window
  jobType: JobType | null;
  wellWater: boolean;
  contractorId: string | null;
  arrivedAt: string | null;
  endedAt: string | null;
  source: "website" | "manual";
  closedAt: string | null;
  closeNote: string | null;
  createdAt: string;
};

/**
 * The money a viewer is allowed to see on a lead. Admins see it all. Limited
 * users only see what's still owed, so they know what to collect without
 * knowing the price or what was paid.
 */
export type LeadMoney =
  | { full: true; totalCents: number; paidCents: number; dueCents: number; discountCents: number }
  | { full: false; dueCents: number };

export function leadMoney(lead: Pick<LeadRecord, "totalCents" | "paidCents" | "discountCents">, viewer: { role: Role }): LeadMoney {
  const dueCents = Math.max(0, lead.totalCents - lead.paidCents);
  return can(viewer, "money.view")
    ? { full: true, totalCents: lead.totalCents, paidCents: lead.paidCents, dueCents, discountCents: lead.discountCents }
    : { full: false, dueCents };
}

/** What a lead card and the lead page get: safe to send to the browser. */
export type LeadView = {
  id: string;
  contactId: string;
  status: LeadStatus;
  stageId: string;
  title: string;
  installDate: string | null;
  installTime: string | null;
  jobType: JobType | null;
  wellWater: boolean;
  /** From the contractor app */
  arrivedAt: string | null;
  endedAt: string | null;
  promoCode: string | null;
  source: "website" | "manual";
  closedAt: string | null;
  closeNote: string | null;
  createdAt: string;
  money: LeadMoney;
  contact: {
    name: string;
    phone: string;
    email: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    zip: string | null;
    birthDate: string | null;
    hasCardOnFile: boolean;
  };
  contractor: { id: string; name: string } | null;
};
