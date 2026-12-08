import { PASSWORD_REGEX } from '@/auth/utils/passwordRegex';

describe('PASSWORD_REGEX', () => {
  it('should match passwords with at least 8 characters', () => {
    const validPassword = 'password123';
    const invalidPassword = '1234567';

    expect(PASSWORD_REGEX.test(validPassword)).toBe(true);
    expect(PASSWORD_REGEX.test(invalidPassword)).toBe(false);
  });

  // Growth OS CRM product standard §4.1: 8–128 characters (matches the
  // server PASSWORD_REGEX in auth.util.ts).
  it('should match passwords with at most 128 characters', () => {
    const validPassword = 'a'.repeat(128);
    const invalidPassword = 'a'.repeat(129);

    expect(PASSWORD_REGEX.test(validPassword)).toBe(true);
    expect(PASSWORD_REGEX.test(invalidPassword)).toBe(false);
  });
});
