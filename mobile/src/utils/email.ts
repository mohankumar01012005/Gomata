/** Email helpers. The server re-checks everything; this is only for quick feedback. */

/** Trimmed + lowercase, the way the server stores it. */
export const normalizeEmail = (input: string): string => input.trim().toLowerCase();

/** Loose check: something@something.something, no spaces. */
export function isValidEmail(input: string): boolean {
  const email = normalizeEmail(input);
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}
