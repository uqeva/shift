import { describe, expect, it } from 'vitest';

import { legalBaseFrom, legalLinksOf } from '@/lib/legal';

describe('the legal pages are linked from a build input, never committed (story 22.5, O2)', () => {
  it('takes a bare https origin, trimmed, with or without its slash', () => {
    expect(legalBaseFrom('https://example.invalid')).toBe('https://example.invalid');
    expect(legalBaseFrom('  https://Example.invalid/\n')).toBe('https://example.invalid');
    expect(legalBaseFrom('http://127.0.0.1:8088')).toBe('http://127.0.0.1:8088');
    expect(legalLinksOf('https://example.invalid')).toEqual({
      terms: 'https://example.invalid/uvjeti-koristenja',
      privacy: 'https://example.invalid/privatnost',
    });
  });

  it('answers none for unset, blank or anything that is not a bare secure origin', () => {
    for (const raw of [
      undefined,
      '',
      '   ',
      'example.invalid',
      'http://example.invalid',
      'https://example.invalid/uvjeti',
      'https://example.invalid/?a=1',
      'https://example.invalid/?',
      'https://example.invalid/#x',
      'https://user@example.invalid',
      'javascript:alert(1)',
      'ftp://example.invalid',
      '//example.invalid',
    ]) {
      expect(legalBaseFrom(raw), String(raw)).toBeNull();
    }
  });
});
