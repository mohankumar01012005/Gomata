import { groupIndian } from './format';

export type PadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.' | 'del';

/** Next text after pressing one number pad key. Keeps the text a valid number while typing. */
export function pressKey(
  value: string,
  key: PadKey,
  { decimal = false, maxLength = 7, keepZeros = false } = {} as {
    decimal?: boolean;
    maxLength?: number;
    /** Keep leading zeros (OTP and phone numbers). */
    keepZeros?: boolean;
  },
): string {
  if (key === 'del') return value.slice(0, -1);
  if (value.length >= maxLength) return value;
  if (key === '.') return !decimal || value.includes('.') ? value : `${value || '0'}.`;
  const decimals = value.split('.')[1];
  if (decimals !== undefined && decimals.length >= 2) return value;
  if (value === '0' && !keepZeros) return key;
  return value + key;
}

/** "12.5" -> 12.5, "" -> 0 */
export const toNumber = (text: string): number => Number.parseFloat(text) || 0;

/** 12.5 -> "12.5", null or 0 -> "" */
export const toText = (value: number | null | undefined): string => (value ? String(value) : '');

/** Rupees are shown with Indian commas while typing: "72000" -> "72,000". */
export function showTyped(text: string, prefix?: string): string {
  if (prefix !== '₹' || !text) return text;
  const [whole = '0', decimals] = text.split('.');
  return groupIndian(Number(whole)) + (decimals === undefined ? '' : `.${decimals}`);
}
