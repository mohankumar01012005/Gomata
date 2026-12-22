/**
 * Indian mobile number helpers (shared rules with server/src/routes/auth.ts).
 * A valid number has 10 digits and starts with 6, 7, 8 or 9.
 */

/** Keep digits only and cap at 10, for use while the user is typing. */
export function sanitizePhoneInput(input: string): string {
  return input.replace(/\D/g, '').slice(0, 10);
}

/** Accepts "98765 43210", "+91 98765-43210", "09876543210". Returns +91XXXXXXXXXX or null. */
export function normalizeIndianPhone(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  let local = digits;
  if (digits.length === 12 && digits.startsWith('91')) {
    local = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    local = digits.slice(1);
  }
  return /^[6-9]\d{9}$/.test(local) ? `+91${local}` : null;
}

export const isValidIndianPhone = (input: string): boolean => normalizeIndianPhone(input) !== null;

/** "+919876543210" -> "+91 98765 43210" */
export function formatPhone(e164: string): string {
  const m = /^\+91(\d{5})(\d{5})$/.exec(e164);
  return m ? `+91 ${m[1]} ${m[2]}` : e164;
}
