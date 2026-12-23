"use client";

import type { InputHTMLAttributes } from "react";
import { typingPhone } from "@/lib/phone";
import { EMAIL_PATTERN } from "@/lib/validate";
import { Input } from "./Field";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type">;

/** Formats as it's typed (314-555-1234) and stops at 10 digits. */
export function PhoneInput(props: Props) {
  return (
    <Input
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      placeholder="314-555-1234"
      pattern="\d{3}-\d{3}-\d{4}"
      title="A 10-digit phone number, like 314-555-1234"
      {...props}
      defaultValue={typeof props.defaultValue === "string" ? typingPhone(props.defaultValue) : props.defaultValue}
      onInput={(e) => {
        e.currentTarget.value = typingPhone(e.currentTarget.value);
      }}
    />
  );
}

/** Digits only, 5 of them. The server also checks the ZIP is real. */
export function ZipInput(props: Props) {
  return (
    <Input
      inputMode="numeric"
      autoComplete="postal-code"
      maxLength={5}
      pattern="\d{5}"
      title="A 5-digit ZIP code"
      {...props}
      onInput={(e) => {
        e.currentTarget.value = e.currentTarget.value.replace(/\D/g, "").slice(0, 5);
      }}
    />
  );
}

export function EmailInput(props: Props) {
  return <Input type="email" autoComplete="email" pattern={EMAIL_PATTERN} title="An email like name@example.com" {...props} />;
}
