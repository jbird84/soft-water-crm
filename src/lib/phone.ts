/** US phone numbers. Contacts are matched on the E.164 form. */

/** "(314) 555-1234" → "+13145551234"; null when it isn't 10 digits. */
export function toE164(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  const ten = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  return ten.length === 10 ? `+1${ten}` : null;
}

/** "+13145551234" → "(314) 555-1234" */
export function formatPhone(e164: string): string {
  const d = e164.replace(/\D/g, "").slice(-10);
  if (d.length !== 10) return e164;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}
