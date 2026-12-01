import { redirect } from '@tanstack/react-router';

import { ACCOUNT_ORGANIZATION, ACCOUNT_PERSONAL, type AccountModeReader } from '@/features/navigation/services/account-mode';
import { DESTINATIONS } from '@/features/navigation/utils/destinations';
import {
  MEMBER_ROLE_UNAVAILABLE,
  isAdministrator,
  type MemberRoleOutcome,
  type MemberRoleReader,
} from '@/features/navigation/services/role';

/**
 * The admin route guard, ONCE (B393).
 *
 * About ten admin-only routes carried the same `beforeLoad` copied verbatim —
 * read the level, fail closed on a rejection, admit an administrator, forward
 * anybody else to the first destination — and decided it with a predicate
 * named for reading members. Copies drift, and `router.test.ts` had to drive
 * each one to stop that. Now every admin-only route registers
 * {@link requireAdmin} (or, for `/ljudi/novi`, a guard from
 * {@link adminGuard} whose admitted branch redirects), and the decision is
 * `isAdministrator`'s.
 *
 * THE READER ARRIVES THROUGH THE ROUTER CONTEXT, as before: it keeps every
 * branch executable from the node suite and keeps `supabaseClient()` — which
 * throws on a fresh clone with no `.env.local` — out of the guard.
 *
 * IT FORWARDS, IT DOES NOT REFUSE: a member who types an admin URL is sent to
 * the first destination with `replace: true`, so Back is not a loop.
 */

/** Where a refused session is sent: the FIRST destination, read from the table
 *  rather than written as a path, the same one `/` forwards to. */
const FIRST_DESTINATION = DESTINATIONS[0];

/** As much of a `beforeLoad`'s options as the role read uses. */
export interface RoleGuardOptions {
  readonly context: {
    readonly currentMemberRole: MemberRoleReader;
    /** STORY 22.2: the account's kind; absent (a node test's context), an organization's. */
    readonly currentAccountMode?: AccountModeReader | undefined;
  };
  /** TanStack's reason for the run; `stay` is a search-only navigation. */
  readonly cause?: 'preload' | 'enter' | 'stay' | undefined;
}

/**
 * The signed-in member's level for a route guard, never a rejection.
 *
 * THREE OUTCOMES, and the third is why the read is wrapped: the reader can
 * REJECT — the client throws on a build with no environment, storage can be
 * blocked, and a read over its time budget rejects too — and an escaping
 * rejection resolves the route to the error screen rather than to a decision.
 * FAILING CLOSED, and not silently: the cause is logged and the outcome is
 * `MEMBER_ROLE_UNAVAILABLE`, which no guard admits.
 *
 * A ROUTE THAT STAYS (`cause: 'stay'`, a search-only navigation such as typing
 * in `/ljudi`'s search) reuses the cached answer rather than reading the level
 * per keystroke (E878). Entering a route still reads it fresh.
 */
export async function guardMemberRole({ context, cause }: RoleGuardOptions): Promise<MemberRoleOutcome> {
  try {
    return await context.currentMemberRole({ reuse: cause === 'stay' });
  } catch (failure) {
    console.error(MEMBER_ROLE_UNAVAILABLE, failure);

    return { ok: false, code: MEMBER_ROLE_UNAVAILABLE };
  }
}

/**
 * An admin-only route's `beforeLoad`.
 *
 * `admitted` runs for an administrator and may throw a redirect of its own
 * (`/ljudi/novi` sends an admin on to the add dialog); without it an
 * administrator is let through. Anybody else — a member, or a level that
 * could not be read — is forwarded to the first destination, replacing the
 * entry.
 */
export function adminGuard(admitted?: () => void): (options: RoleGuardOptions) => Promise<void> {
  return async (options) => {
    if (isAdministrator(await guardMemberRole(options))) {
      admitted?.();

      return;
    }

    throw redirect({ to: FIRST_DESTINATION.path, replace: true });
  };
}

/** The guard every admin-only screen registers, by identity (`router.test.ts`). */
export const requireAdmin = adminGuard();

/** As much of a `beforeLoad`'s options as the account-mode read uses. */
export interface AccountGuardOptions {
  readonly context: { readonly currentAccountMode?: AccountModeReader | undefined };
}

/**
 * STORY 22.2 (AD-29, P-3): THE ONE GUARD every route hidden from a personal
 * account shares — *Za odluku* and its children, *Ručni raspored*, *Ljudi* and
 * its children, *Povijest promjena*, *Timovi i raspored*, a team's roster,
 * the swap and request forms, setup's steps 2–7. (*Postavke rotacije* is not
 * hidden: for a personal account it renders *Moj turnus*'s list.)
 * A personal account is sent to the first destination (*Danas*), replacing the
 * entry, whether it came by URL, a notification or a stored link.
 *
 * NAVIGATION, NOT THE CONTROL: the database refuses a second member and any
 * team in a personal account (0086). A mode that cannot be read, or no reader
 * in the context, admits (`@/features/navigation/services/account-mode`).
 */
export async function withholdFromPersonal(options: AccountGuardOptions): Promise<void> {
  const read = options.context.currentAccountMode;

  if (read === undefined) return;
  if ((await read()) === ACCOUNT_PERSONAL) throw redirect({ to: FIRST_DESTINATION.path, replace: true });
}

/**
 * An admin-only route hidden from a personal account: the shared admin guard,
 * then {@link withholdFromPersonal}. Registered by identity, as
 * {@link requireAdmin} is.
 */
export const requireOrganizationAdmin = async (options: RoleGuardOptions): Promise<void> => {
  await requireAdmin(options);
  await withholdFromPersonal(options);
};

/** The shift type a route's params name (`$id`), or `null` on the list. */
function typeIdOf(params: unknown): string | null {
  if (typeof params !== 'object' || params === null) return null;

  const id = (params as Readonly<Record<string, unknown>>)['id'];

  return typeof id === 'string' && id !== '' ? id : null;
}

/**
 * STORY 22.3 (the `/postavke-rotacije` deferral of 22.2): *Postavke rotacije*
 * and its shift type editor are an organization's. A personal account's shift
 * types are *Moj turnus*'s, so it is sent there — the list to `/moj-turnus`,
 * one type to `/moj-turnus/smjene/$id` — replacing the entry: one URL for one
 * page. The shared admin guard first; a mode that cannot be read admits, as
 * {@link withholdFromPersonal} does. Registered by identity on both routes.
 */
export const requireRotationSettings = async (options: RoleGuardOptions): Promise<void> => {
  await requireAdmin(options);

  const read = options.context.currentAccountMode;

  if (read === undefined || (await read()) !== ACCOUNT_PERSONAL) return;

  // Read structurally: naming `params` in the options' type would widen every
  // route's own params as TanStack infers them.
  const id = typeIdOf((options as { readonly params?: unknown }).params);

  if (id !== null) throw redirect({ to: '/moj-turnus/smjene/$id', params: { id }, replace: true });

  throw redirect({ to: '/moj-turnus', replace: true });
};

/**
 * STORY 22.4 (the `/moj-turnus` deferral of 22.3): *Moj turnus* and its shift
 * type editor are a personal account's. An organization's admin who types the
 * URL is sent to its own *Postavke rotacije* — the list to
 * `/postavke-rotacije`, one type to `/postavke-rotacije/tipovi-smjena/$id` —
 * replacing the entry, the mirror of {@link requireRotationSettings}. The
 * shared admin guard first. A personal account is admitted, and so are a
 * mode that cannot be read (`ACCOUNT_UNKNOWN`) and no reader in the context:
 * only an organization positively read is sent away. NAVIGATION, NOT A
 * CONTROL: the writes on either page are the shipped ones, under the same
 * policies.
 */
export const requirePersonalTurnus = async (options: RoleGuardOptions): Promise<void> => {
  await requireAdmin(options);

  const read = options.context.currentAccountMode;

  if (read === undefined || (await read()) !== ACCOUNT_ORGANIZATION) return;

  const id = typeIdOf((options as { readonly params?: unknown }).params);

  if (id !== null) throw redirect({ to: '/postavke-rotacije/tipovi-smjena/$id', params: { id }, replace: true });

  throw redirect({ to: '/postavke-rotacije', replace: true });
};
