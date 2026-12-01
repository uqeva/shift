import { onlineManager, type QueryClient } from '@tanstack/react-query';

import { isPersonalAccount } from '@/features/auth/services/session-destination';
import {
  ORGANIZATION_SNAPSHOT_KEY,
  organizationTable,
  readOrganization,
  type OrganizationOutcome,
} from '@/features/organization/services/snapshot';
import { queryClient } from '@/lib/query-client';
import { withinTimeBudget } from '@/utils/time-budget';

/**
 * STORY 22.2 (AD-29): which kind of account the signed-in session is in, for
 * the route guard that keeps a personal account away from an organization's
 * routes (`withholdFromPersonal`, `@/features/navigation/services/admin-guard`).
 *
 * THE ONE FACT, read where every surface reads it: `personal` on the
 * organization snapshot, decided by `isPersonalAccount`. Through the one query
 * cache under `ORGANIZATION_SNAPSHOT_KEY`, which the chrome already holds, so a
 * guard costs no read of its own on a warm session.
 *
 * NAVIGATION, NOT A CONTROL. The database refuses a second member and any team
 * in a personal account (0086), and every policy still decides every read. So
 * a failure here ADMITS (an organization's answer) and is logged: failing
 * closed would send an operator's admin away from their own screens whenever
 * the organization row could not be read.
 *
 * STORY 22.4: a mode that cannot be read is {@link ACCOUNT_UNKNOWN}, not an
 * organization's, so a guard that sends an ORGANIZATION away (`/moj-turnus`'s)
 * admits it too. Every guard that keeps a personal account away still admits
 * it, since it is not `personal`.
 */
export type AccountMode = 'personal' | 'organization' | 'unknown';

export const ACCOUNT_PERSONAL: AccountMode = 'personal';
export const ACCOUNT_ORGANIZATION: AccountMode = 'organization';
/** The organization could not be read (story 22.4): every guard admits. */
export const ACCOUNT_UNKNOWN: AccountMode = 'unknown';

/** Logged when the mode cannot be read; the guard then admits. */
export const ACCOUNT_MODE_UNAVAILABLE = 'ACCOUNT_MODE_UNAVAILABLE';

/** The reader the router context carries (`__root.tsx`). */
export type AccountModeReader = () => Promise<AccountMode>;

/** As much of the query cache as the reader uses. */
export type AccountModeCache = Pick<QueryClient, 'fetchQuery' | 'getQueryData'>;

/**
 * The mode an organization read's answer names: personal only for a read
 * snapshot that says so, an organization's for any other read snapshot, and
 * unknown with no answer or a failed one (story 22.4).
 */
export function accountModeOf(outcome: OrganizationOutcome | undefined): AccountMode {
  if (outcome === undefined || !outcome.ok) return ACCOUNT_UNKNOWN;

  return isPersonalAccount(outcome.snapshot) ? ACCOUNT_PERSONAL : ACCOUNT_ORGANIZATION;
}

/**
 * The reader over a cache. ONLINE, the snapshot cached under the key if one
 * was read, else one read (`fetchQuery`: the flag never changes in a session
 * but by the operator's conversion, which only widens). OFFLINE, the
 * cached snapshot alone: a fetch with no connection pauses, and a guard waiting
 * on it would leave the route pending for good.
 */
export function cachedAccountMode(
  cache: AccountModeCache,
  read: () => Promise<OrganizationOutcome>,
  isOnline: () => boolean,
): AccountModeReader {
  return async () => {
    if (!isOnline()) return accountModeOf(cache.getQueryData<OrganizationOutcome>(ORGANIZATION_SNAPSHOT_KEY));

    // A snapshot already read is served; a cached FAILURE (`readOrganization`
    // resolves one as data) or no entry is read again, so one failed read
    // never admits a personal account for the rest of the session.
    const cached = cache.getQueryData<OrganizationOutcome>(ORGANIZATION_SNAPSHOT_KEY);

    if (cached !== undefined && cached.ok) return accountModeOf(cached);

    try {
      const answer = await cache.fetchQuery({ queryKey: ORGANIZATION_SNAPSHOT_KEY, queryFn: read });

      if (!answer.ok) console.error(ACCOUNT_MODE_UNAVAILABLE, answer.code);

      return accountModeOf(answer);
    } catch (failure) {
      console.error(ACCOUNT_MODE_UNAVAILABLE, failure);

      return ACCOUNT_UNKNOWN;
    }
  };
}

/** The organization read, bound to the shipped client and bounded in time (B334). */
const readOrganizationSnapshot: () => Promise<OrganizationOutcome> = withinTimeBudget(() =>
  readOrganization(organizationTable()),
);

/**
 * The reader the router binds into its context. IMPORTED, never an arrow in
 * `router.ts`, for the reason `routeMemberRole` is (`router.test.ts` pins it
 * by identity).
 */
export const routeAccountMode: AccountModeReader = cachedAccountMode(queryClient, readOrganizationSnapshot, () =>
  onlineManager.isOnline(),
);
