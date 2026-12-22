import { isValidEmail, normalizeEmail } from '../email';

describe('email helpers', () => {
  it('normalizes like the server', () => {
    expect(normalizeEmail('  Ramesh@Example.COM ')).toBe('ramesh@example.com');
  });

  it.each(['ramesh@example.com', 'r.kumar+farm@mail.co.in', ' Ramesh@Gmail.com '])(
    'accepts %s',
    email => expect(isValidEmail(email)).toBe(true),
  );

  it.each(['', 'ramesh', 'ramesh@', 'ramesh@gmail', '@gmail.com', 'ram esh@gmail.com', 'a@b.c'])(
    'rejects %p',
    email => expect(isValidEmail(email)).toBe(false),
  );
});
