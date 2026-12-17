// Form rules shared by the forms; the limits match the API's DTOs.
// Each rule returns a short message when the value is not valid, else undefined.
import { useState } from "react";

export const LIMITS = {
  username: 50,
  name: 100,
  bio: 160,
  postTitle: 200,
  postBody: 50000,
  comment: 2000,
  passwordBytes: 4096,
  passwordMin: 8,
} as const;

export type Rule = string | undefined;

/** Required text: not blank (whitespace only counts as blank), at most `max` characters. */
export function validateRequired(label: string, value: string, max: number): Rule {
  if (value.trim() === "") return `${label} is required`;
  if (value.length > max) return `${label} must be ${max} characters or fewer`;
  return undefined;
}

/** Optional text: at most `max` characters. */
export function validateOptional(label: string, value: string, max: number): Rule {
  if (value.length > max) return `${label} must be ${max} characters or fewer`;
  return undefined;
}

const byteLength = (value: string) => new TextEncoder().encode(value).length;

const tooLong = (label: string, value: string): Rule =>
  byteLength(value) > LIMITS.passwordBytes ? `${label} is too long` : undefined;

/** Login username: 1 to 50 characters, not blank. */
export const validateUsername = (value: string) => validateRequired("Username", value, LIMITS.username);

/** Login password (and the current one when changing it): only checked for being empty, so existing passwords keep working. */
export function validateExistingPassword(label: string, value: string): Rule {
  if (value === "") return `${label} is required`;
  return tooLong(label, value);
}

/** A new password: 8+ characters with a lowercase letter, an uppercase letter, a number and a special character. */
export function validateNewPassword(value: string): Rule {
  if (value === "") return "New password is required";
  if (Array.from(value).length < LIMITS.passwordMin) return `New password must be at least ${LIMITS.passwordMin} characters`;
  if (!/\p{Ll}/u.test(value)) return "New password needs a lowercase letter";
  if (!/\p{Lu}/u.test(value)) return "New password needs an uppercase letter";
  if (!/\p{N}/u.test(value)) return "New password needs a number";
  if (!/[^\p{L}\p{N}]/u.test(value)) return "New password needs a special character (not a letter or a number)";
  return tooLong("New password", value);
}

export function validateRepeat(newPassword: string, repeat: string): Rule {
  return newPassword === repeat ? undefined : "Passwords do not match";
}

/**
 * Which fields have been left (blurred). A field's error is only shown once
 * it was touched, and from then on follows what is typed.
 */
export function useTouched() {
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  return {
    /** `error` if the field was touched, else undefined. */
    show: (name: string, error: Rule): Rule => (touched[name] ? error : undefined),
    /** onBlur handler for a field. */
    touch: (name: string) => () => setTouched((t) => (t[name] ? t : { ...t, [name]: true })),
    reset: () => setTouched({}),
  };
}
