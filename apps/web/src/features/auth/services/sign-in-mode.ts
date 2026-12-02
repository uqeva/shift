import { NOTHING_REMEMBERED } from '@/features/auth/services/last-organization';

/**
 * Which of the sign-in screen's two forms opens (story 22.7).
 *
 * Self-service signup founds personal accounts only (AD-29), and those sign in
 * with an e-mail address and a password. Members of an organization the
 * operator opened sign in with the organization's slug, a username and a
 * password (AD-12). The screen is personal first: a segmented control at its
 * top, *Osobni račun* (the default) or *Član organizacije*.
 *
 * WHICH ONE OPENS, in order:
 *
 *   1. A slug in the URL (`/prijava/<slug>`, the link an organization shares)
 *      opens the member form: the link already names the organization.
 *   2. With signup off in this build there are no personal accounts to offer,
 *      so there is no control and the member form is the screen, as before.
 *   3. The choice this device made last, when it is one of the two.
 *   4. An organization this device has signed into (`last-organization`):
 *      a member coming back after signing out finds their form.
 *   5. Otherwise *Osobni račun*.
 *
 * The `Storage` is a PARAMETER (AD-15), as in `last-organization.ts`, and every
 * access sits in a `try`/`catch`: blocked site data or a full quota must never
 * fail the sign-in screen. Unreadable storage reads as no choice, and an
 * unwritable one remembers nothing.
 */

export const PERSONAL = 'personal';
export const MEMBER = 'member';

export type SignInMode = typeof PERSONAL | typeof MEMBER;

/** The one key this module writes: the segment, never anything about a person. */
export const SIGN_IN_MODE_KEY = 'shift.signInMode';

/** The stored choice, or `null` when none usable is stored or storage refuses. */
export function readMode(storage: Storage | null): SignInMode | null {
  if (storage === null) return null;

  try {
    const stored = storage.getItem(SIGN_IN_MODE_KEY);

    return stored === PERSONAL || stored === MEMBER ? stored : null;
  } catch {
    return null;
  }
}

/** Remembers the segment the person chose on this device. */
export function rememberMode(storage: Storage | null, mode: SignInMode): void {
  if (storage === null) return;

  try {
    storage.setItem(SIGN_IN_MODE_KEY, mode);
  } catch {
    // An unwritable storage remembers nothing; the screen works the same.
  }
}

export interface ModeInputs {
  /** The URL slug, on `/prijava/<slug>`. */
  readonly slug: string | undefined;
  /** Whether this build offers signup (AD-21's switch), and so personal accounts. */
  readonly signupOffered: boolean;
  /** {@link readMode}'s answer. */
  readonly rememberedMode: SignInMode | null;
  /** `last-organization`'s answer, `NOTHING_REMEMBERED` when none. */
  readonly rememberedOrganization: string;
}

/** The form the screen opens on, by the order in the module's comment. */
export function initialMode({ slug, signupOffered, rememberedMode, rememberedOrganization }: ModeInputs): SignInMode {
  if (slug !== undefined || !signupOffered) return MEMBER;
  if (rememberedMode !== null) return rememberedMode;
  if (rememberedOrganization !== NOTHING_REMEMBERED) return MEMBER;

  return PERSONAL;
}
