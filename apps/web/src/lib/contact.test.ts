import { describe, expect, it } from 'vitest';

import { contactEmailFrom, contactHrefOf } from '@/lib/contact';

describe('the contact address is a build input, never committed (story 22.2, P-7)', () => {
  it('takes an address, trimmed', () => {
    expect(contactEmailFrom('kontakt@example.invalid')).toBe('kontakt@example.invalid');
    expect(contactEmailFrom('  kontakt@example.invalid\n')).toBe('kontakt@example.invalid');
    expect(contactHrefOf('kontakt@example.invalid')).toBe('mailto:kontakt@example.invalid');
  });

  it('answers none for unset, blank or anything that is not one address, so the line is plain text', () => {
    for (const raw of [undefined, '', '   ', 'kontakt', 'kontakt@', '@example.invalid', 'a b@example.invalid', 'a@b@example.invalid', 'kontakt@example', '<a@example.invalid>', 'a@127.0.0.1', 'a@b.hr?subject=x', 'a%b@primjer.hr']) {
      expect(contactEmailFrom(raw), String(raw)).toBeNull();
    }
    expect(contactEmailFrom(`${'a'.repeat(250)}@example.invalid`)).toBeNull();
  });
});
