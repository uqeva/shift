/**
 * STORY 22.2 (AD-29, P-7): the platform's contact address, the build input
 * `VITE_CONTACT_EMAIL`, for the line *Za tvrtke i organizacije: javi nam se*.
 *
 * ONE VALUE FOR THE PLATFORM, never an organization setting, and NEVER
 * COMMITTED: the deploy builds it from the environment's variable
 * (`.github/actions/deploy`), and `scripts/ci/require-config.mjs` refuses a
 * production build without a real one. A local or e2e build gets the
 * placeholder `kontakt@example.invalid` from `scripts/ci/write-local-env.mjs`.
 *
 * Unset, blank or not an address: `null`, and the line is plain text, as it
 * was before this story, rather than a `mailto:` to nowhere.
 */

/**
 * `local@domain.tld`: letters, digits and `._+-` before the `@`, a host name
 * of labels and a letter TLD after it. No IP literal, no `?`, `&`, `#`, `%`
 * or `/`, so the `mailto:` carries nothing but the address. The same pattern
 * as `scripts/ci/require-config.mjs`'s `CONTACT_EMAIL` (`test/ci-scripts.test.ts`).
 */
export const CONTACT_EMAIL = /^[A-Za-z0-9._+-]+@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/;

/** The address a raw build value names, or `null`. Pure, so the node suite asserts it. */
export function contactEmailFrom(raw: string | undefined): string | null {
  const value = (raw ?? '').trim();

  return value.length <= 254 && CONTACT_EMAIL.test(value) ? value : null;
}

/** This build's contact address, or `null`. */
export function contactEmail(): string | null {
  return contactEmailFrom(import.meta.env.VITE_CONTACT_EMAIL);
}

/** The `mailto:` for an address. */
export function contactHrefOf(address: string): string {
  return `mailto:${address}`;
}
