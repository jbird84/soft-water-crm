import { UserError } from "./result";

/** Checks the CRM's forms run in the browser and its actions run again on the server. */

/** Something@something.something: a basic check, not proof the inbox exists. */
export const EMAIL_PATTERN = "[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}";
const EMAIL = new RegExp(`^${EMAIL_PATTERN}$`);

export const isEmail = (value: string) => EMAIL.test(value.trim());
export const isZip = (value: string) => /^\d{5}$/.test(value.trim());

/** A typed-in email, lowercased; null when blank (unless it's required). */
export function cleanEmail(value: string | null | undefined, required = false): string | null {
  const email = (value ?? "").trim().toLowerCase();
  if (!email) {
    if (required) throw new UserError("Enter an email.");
    return null;
  }
  if (!isEmail(email)) throw new UserError("Enter a valid email, like name@example.com.");
  return email;
}
