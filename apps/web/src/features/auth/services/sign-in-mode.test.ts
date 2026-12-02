import { describe, expect, it } from 'vitest';

import { NOTHING_REMEMBERED } from '@/features/auth/services/last-organization';
import {
  initialMode,
  MEMBER,
  PERSONAL,
  readMode,
  rememberMode,
  SIGN_IN_MODE_KEY,
} from '@/features/auth/services/sign-in-mode';

/**
 * Which sign-in form opens (story 22.7), executed on a fake `Storage` (AD-15):
 * personal first, the member form for an organization's link, and the choice a
 * device made remembered, with storage that throws reading as no choice.
 */

function memoryStorage(initial: Record<string, string> = {}): Storage & { readonly writes: string[][] } {
  const values = new Map(Object.entries(initial));
  const writes: string[][] = [];

  return {
    writes,
    get length() {
      return values.size;
    },
    clear: () => {
      values.clear();
    },
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => {
      values.delete(key);
    },
    setItem: (key, value) => {
      writes.push([key, value]);
      values.set(key, value);
    },
  };
}

function refusingStorage(): Storage {
  const refuse = (): never => {
    throw new DOMException('blocked', 'SecurityError');
  };

  return {
    get length(): number {
      return refuse();
    },
    clear: refuse,
    getItem: refuse,
    key: refuse,
    removeItem: refuse,
    setItem: refuse,
  };
}

const NEW_DEVICE = { slug: undefined, signupOffered: true, rememberedMode: null, rememberedOrganization: NOTHING_REMEMBERED };

describe('the form the sign-in screen opens on (story 22.7)', () => {
  it('is Osobni račun on a new device, with signup offered and no slug', () => {
    expect(initialMode(NEW_DEVICE)).toBe(PERSONAL);
  });

  it("is Član organizacije on an organization's link, whatever the device chose", () => {
    expect(initialMode({ ...NEW_DEVICE, slug: 'dvd-kastel-novi' })).toBe(MEMBER);
    expect(initialMode({ ...NEW_DEVICE, slug: 'dvd-kastel-novi', rememberedMode: PERSONAL })).toBe(MEMBER);
  });

  it('is the member form, with no choice, when the build offers no signup', () => {
    expect(initialMode({ ...NEW_DEVICE, signupOffered: false })).toBe(MEMBER);
    expect(initialMode({ ...NEW_DEVICE, signupOffered: false, rememberedMode: PERSONAL })).toBe(MEMBER);
  });

  it("is the device's last choice, before the organization it remembers", () => {
    expect(initialMode({ ...NEW_DEVICE, rememberedMode: MEMBER })).toBe(MEMBER);
    expect(initialMode({ ...NEW_DEVICE, rememberedMode: PERSONAL, rememberedOrganization: 'dvd-kastel-novi' })).toBe(PERSONAL);
  });

  it('is the member form for a device that has signed into an organization and chose nothing', () => {
    expect(initialMode({ ...NEW_DEVICE, rememberedOrganization: 'dvd-kastel-novi' })).toBe(MEMBER);
  });
});

describe('the remembered choice', () => {
  it('reads back what was remembered, under its one key', () => {
    const storage = memoryStorage();

    rememberMode(storage, MEMBER);
    expect(storage.writes).toEqual([[SIGN_IN_MODE_KEY, MEMBER]]);
    expect(readMode(storage)).toBe(MEMBER);
    rememberMode(storage, PERSONAL);
    expect(readMode(storage)).toBe(PERSONAL);
  });

  it('reads anything else as no choice', () => {
    expect(readMode(memoryStorage())).toBeNull();
    expect(readMode(memoryStorage({ [SIGN_IN_MODE_KEY]: 'admin' }))).toBeNull();
    expect(readMode(null)).toBeNull();
  });

  it('never throws on storage that refuses, and remembers nothing there', () => {
    expect(readMode(refusingStorage())).toBeNull();
    expect(() => {
      rememberMode(refusingStorage(), PERSONAL);
    }).not.toThrow();
    expect(() => {
      rememberMode(null, PERSONAL);
    }).not.toThrow();
  });
});
