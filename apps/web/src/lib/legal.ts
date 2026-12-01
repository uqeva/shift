/**
 * STORY 22.5 (AD-28 as amended; O2, P-8): where `/registracija` links the
 * terms of use and the privacy notice. The build input `VITE_LEGAL_BASE_URL`
 * is the public page's canonical origin (`https://<domain>`), whose image
 * serves both pages; never committed. `scripts/ci/require-config.mjs` refuses
 * `VITE_SIGNUP_ENABLED` for any environment without a valid one, so no open
 * door lacks the links. A local or e2e build gets the placeholder
 * `https://example.invalid` from `scripts/ci/write-local-env.mjs`.
 *
 * Unset, blank or not a bare origin: `null`, and the sentence is plain text
 * rather than two links to nowhere.
 */

/** The two pages, as the landing image serves them (`deploy/landing/default.conf`). */
export const LEGAL_PATHS = { terms: '/uvjeti-koristenja', privacy: '/privatnost' } as const;

/** Each link opens in a new tab, so the typed form stays; the page gets no opener and no referrer. */
export const LEGAL_LINK_TARGET = '_blank';
export const LEGAL_LINK_REL = 'noopener noreferrer';

export interface LegalLinks {
  readonly terms: string;
  readonly privacy: string;
}

function isLoopback(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '[::1]' || /^127(?:\.\d{1,3}){3}$/.test(hostname);
}

/**
 * The origin a raw build value names, or `null`: an `https:` origin (plain
 * `http:` only to a loopback host, for a local landing), with no user, path,
 * query or fragment. Pure, so the node suite asserts it.
 */
export function legalBaseFrom(raw: string | undefined): string | null {
  const value = (raw ?? '').trim();
  if (value === '') return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const secure = url.protocol === 'https:' || (url.protocol === 'http:' && isLoopback(url.hostname));
  if (!secure || url.username !== '' || url.password !== '') return null;
  if (url.href !== `${url.origin}/` || value.endsWith('?') || value.endsWith('#')) return null;

  return url.origin;
}

/** The two links under an origin. */
export function legalLinksOf(origin: string): LegalLinks {
  return { terms: `${origin}${LEGAL_PATHS.terms}`, privacy: `${origin}${LEGAL_PATHS.privacy}` };
}

/** This build's two links, or `null`. */
export function legalLinks(): LegalLinks | null {
  const origin = legalBaseFrom(import.meta.env.VITE_LEGAL_BASE_URL);

  return origin === null ? null : legalLinksOf(origin);
}
