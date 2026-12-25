/**
 * A job is only scheduled or given to a contractor once the customer's full
 * address is in: street, city, state and a 5-digit ZIP.
 */
export type AddressParts = { address: string | null; city: string | null; state: string | null; zip: string | null };

/** What's missing, e.g. ["street address", "city"]; empty when it's complete. */
export function missingAddress(c: AddressParts): string[] {
  const missing: string[] = [];
  if (!c.address?.trim()) missing.push("street address");
  if (!c.city?.trim()) missing.push("city");
  if (!c.state?.trim()) missing.push("state");
  if (!/^\d{5}$/.test(c.zip?.trim() ?? "")) missing.push("ZIP");
  return missing;
}

/** "Add the customer's street address and city before scheduling.", or null when complete. */
export function addressNeeded(c: AddressParts, before: string): string | null {
  const missing = missingAddress(c);
  if (missing.length === 0) return null;
  const list = missing.length === 1 ? missing[0] : `${missing.slice(0, -1).join(", ")} and ${missing.at(-1)}`;
  return `Add the customer's ${list} on their profile before ${before}.`;
}
