import { describe, expect, it, vi } from 'vitest';

import { isPersonalAccount } from '@/features/auth/services/session-destination';
import {
  ACCOUNT_MODE_UNAVAILABLE,
  ACCOUNT_ORGANIZATION,
  ACCOUNT_PERSONAL,
  ACCOUNT_UNKNOWN,
  accountModeOf,
  cachedAccountMode,
  type AccountModeCache,
} from '@/features/navigation/services/account-mode';
import { ORGANIZATION_SNAPSHOT_KEY, type OrganizationOutcome } from '@/features/organization/services/snapshot';

/** An outcome carrying only what the decision reads; the rest of a snapshot is irrelevant here. */
function outcome(personal: boolean | undefined): OrganizationOutcome {
  return { ok: true, snapshot: personal === undefined ? {} : { personal } } as unknown as OrganizationOutcome;
}

const FAILED = { ok: false, code: 'ORGANIZATION_UNAVAILABLE' } as unknown as OrganizationOutcome;

function cacheOf(cached: OrganizationOutcome | undefined, fetched?: () => Promise<OrganizationOutcome>): AccountModeCache {
  return {
    getQueryData: vi.fn(() => cached) as unknown as AccountModeCache['getQueryData'],
    fetchQuery: vi.fn((options: { queryFn: () => Promise<OrganizationOutcome> }) =>
      (fetched ?? options.queryFn)(),
    ) as unknown as AccountModeCache['fetchQuery'],
  };
}

describe('the personal mode is one fact (story 22.2, AD-29)', () => {
  it('reads `personal` alone, leniently: only `true` is a personal account', () => {
    expect(isPersonalAccount({ personal: true })).toBe(true);
    expect(isPersonalAccount({ personal: false })).toBe(false);
    expect(isPersonalAccount({})).toBe(false);
    expect(isPersonalAccount(null)).toBe(false);
    expect(isPersonalAccount(undefined)).toBe(false);
  });

  it('answers personal only for a read snapshot that says so', () => {
    expect(accountModeOf(outcome(true))).toBe(ACCOUNT_PERSONAL);
    expect(accountModeOf(outcome(false))).toBe(ACCOUNT_ORGANIZATION);
    expect(accountModeOf(outcome(undefined))).toBe(ACCOUNT_ORGANIZATION);
    // Story 22.4: no answer, or a failed one, is unknown, which every guard admits.
    expect(accountModeOf(FAILED)).toBe(ACCOUNT_UNKNOWN);
    expect(accountModeOf(undefined)).toBe(ACCOUNT_UNKNOWN);
  });
});

describe('the guard reads the mode through the one cache entry', () => {
  it('serves the cached snapshot online, and reads once when there is none', async () => {
    const read = vi.fn(() => Promise.resolve(outcome(true)));

    expect(await cachedAccountMode(cacheOf(outcome(false)), read, () => true)()).toBe(ACCOUNT_ORGANIZATION);
    expect(read).not.toHaveBeenCalled();

    const cold = cacheOf(undefined);

    expect(await cachedAccountMode(cold, read, () => true)()).toBe(ACCOUNT_PERSONAL);
    expect(read).toHaveBeenCalledTimes(1);
    expect(cold.fetchQuery).toHaveBeenCalledWith(expect.objectContaining({ queryKey: ORGANIZATION_SNAPSHOT_KEY }));
  });

  it('reads a cached failure again, so one failed read never admits for the session (review 1)', async () => {
    const noted = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    try {
      const read = vi.fn(() => Promise.resolve(outcome(true)));

      expect(await cachedAccountMode(cacheOf(FAILED), read, () => true)()).toBe(ACCOUNT_PERSONAL);
      expect(read).toHaveBeenCalledTimes(1);
      expect(await cachedAccountMode(cacheOf(undefined), () => Promise.resolve(FAILED), () => true)()).toBe(ACCOUNT_UNKNOWN);
      expect(noted).toHaveBeenCalledWith(ACCOUNT_MODE_UNAVAILABLE, 'ORGANIZATION_UNAVAILABLE');
    } finally {
      noted.mockRestore();
    }
  });

  it('offline, reads the cache alone and never fetches', async () => {
    const read = vi.fn(() => Promise.resolve(outcome(true)));
    const offline = cacheOf(outcome(true));

    expect(await cachedAccountMode(offline, read, () => false)()).toBe(ACCOUNT_PERSONAL);
    expect(offline.fetchQuery).not.toHaveBeenCalled();
    expect(await cachedAccountMode(cacheOf(undefined), read, () => false)()).toBe(ACCOUNT_UNKNOWN);
    expect(read).not.toHaveBeenCalled();
  });

  it('admits (unknown, story 22.4) and logs when the read rejects: the guard is navigation, not the control', async () => {
    const noted = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    try {
      const failing = cacheOf(undefined, () => Promise.reject(new Error('down')));

      expect(await cachedAccountMode(failing, () => Promise.reject(new Error('down')), () => true)()).toBe(
        ACCOUNT_UNKNOWN,
      );
      expect(noted).toHaveBeenCalledWith(ACCOUNT_MODE_UNAVAILABLE, expect.any(Error));
    } finally {
      noted.mockRestore();
    }
  });
});
