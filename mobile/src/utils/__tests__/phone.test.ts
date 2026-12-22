import {
  formatPhone,
  isValidIndianPhone,
  normalizeIndianPhone,
  sanitizePhoneInput,
} from '../phone';

describe('normalizeIndianPhone', () => {
  it.each([
    ['9876543210', '+919876543210'],
    ['98765 43210', '+919876543210'],
    ['+91 98765-43210', '+919876543210'],
    ['919876543210', '+919876543210'],
    ['09876543210', '+919876543210'],
  ])('normalizes %s', (input, expected) => {
    expect(normalizeIndianPhone(input)).toBe(expected);
  });

  it.each(['', '12345', '5876543210', '98765432101', 'abcdefghij'])('rejects %p', input => {
    expect(normalizeIndianPhone(input)).toBeNull();
    expect(isValidIndianPhone(input)).toBe(false);
  });
});

describe('sanitizePhoneInput', () => {
  it('keeps at most 10 digits', () => {
    expect(sanitizePhoneInput('98a76-54 32109')).toBe('9876543210');
  });
});

describe('formatPhone', () => {
  it('groups digits for display', () => {
    expect(formatPhone('+919876543210')).toBe('+91 98765 43210');
  });
});
