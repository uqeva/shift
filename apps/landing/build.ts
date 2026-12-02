/**
 * STORY 21.21 (AD-28). Builds Smjenko's public page into `dist`:
 *
 *   node build.ts                 placeholders (`example.invalid`) for any input not set
 *   node build.ts --production    refuses a missing, invalid or placeholder input
 *
 * The build inputs, none committed (the repository is public):
 *   - `LANDING_APP_URL`        the *Prijava* link, the app's origin;
 *   - `LANDING_CONTACT_EMAIL`  *Javi se*, shown as text and as a `mailto:`;
 *   - `LANDING_SIGNUP_URL`     the two doors (story 22.5), drawn only when set (D-S5;
 *                              unset by default, in production too);
 *   - `LANDING_CANONICAL_URL`  story 21.28: the page's own public origin (the
 *                              apex), a bare origin whose host is not `www.`:
 *                              the canonical link, Open Graph and Twitter
 *                              tags, the JSON-LD, `robots.txt`, `sitemap.xml`
 *                              and the image's `www.` redirect;
 *   - `LANDING_INDEXABLE`      story 21.28: `1` (or `true`) only for the
 *                              production page. Unset, empty, `0` or `false`,
 *                              the page says `noindex, nofollow`, so a staging
 *                              page (or a forgotten flag) never reaches search:
 *                              the safe failure is a page search does not show;
 *   - `LANDING_TERMS_FILE`     story 22.5: the founder's terms of use, a path
 *                              to Croatian Markdown (absolute, or relative to
 *                              where pnpm was run), rendered by `markdown.ts`
 *                              into `/uvjeti-koristenja`;
 *   - `LANDING_PRIVACY_FILE`   story 22.5: the privacy notice, the same way,
 *                              into `/privatnost`;
 *   - `LANDING_PROVIDER_LINE`  story 22.5: the footer's provider
 *                              identification, one line of plain text.
 *
 * Story 22.5: the three legal inputs name the provider, so they are never
 * committed. A plain build uses the committed placeholders (`legal/*.md`, and
 * a placeholder line), each carrying `LEGAL_PLACEHOLDER_MARK`; a production
 * build refuses a missing, unreadable, empty or malformed text, one carrying
 * the mark, and one inside this repository (where it could be committed).
 *
 * A URL is `https:`, or plain `http:` to a loopback host outside production,
 * with no user name or password. An address is `local@domain.tld` (no `%`, no
 * leading, trailing or double dot in the local part, a letter-only TLD, never
 * an IP literal). In production, a reserved name (`RESERVED_DOMAINS`: the
 * `.invalid`, `.test`, `.example`, `.localhost` TLDs and `example.com/.org/.net`,
 * with their subdomains, a trailing dot ignored) and every loopback are refused
 * in each URL and in the address's domain. Every value is HTML-escaped where it
 * lands.
 *
 * Every input, and the output directory (`checkOutDir`: never the repository
 * or an ancestor of this package, and only an empty directory or a previous
 * build), is checked BEFORE anything is written. The build is written into a
 * sibling directory and swapped into place, so a refused or failed build
 * leaves `outDir` as it was.
 *
 * The output: `index.html`, `404.html` and (story 22.5) the two legal pages
 * `uvjeti-koristenja.html` and `privatnost.html`, the stylesheet and both Outfit
 * subsets under `/assets/` with a content hash in their names (served
 * immutable), the three icons copied byte-identical from `apps/web/public`,
 * and (story 21.28) `og-image.png` copied from `src/`, `robots.txt`,
 * `sitemap.xml` (its `lastmod` the build's UTC date) and
 * `_server/www-redirect.conf`, the nginx lines the image moves out of the web
 * root (deploy/landing/Dockerfile) so `www.` is sent to the canonical origin.
 * No dependency: Node's own `fs`, `path` and `crypto`.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { escapeHtml, MarkdownError, renderLegalMarkdown, type LegalDocument } from './markdown.ts';

export { escapeHtml };

const here = dirname(fileURLToPath(import.meta.url));
/** Resolved through symlinks, as a legal text's path is, so the in-repository check compares like with like. */
const REPO_ROOT = realpathSync(resolve(here, '..', '..'));

export const PLACEHOLDER_HOST = 'example.invalid';
export const PLACEHOLDERS = {
  LANDING_APP_URL: `https://app.${PLACEHOLDER_HOST}/`,
  LANDING_CONTACT_EMAIL: `kontakt@${PLACEHOLDER_HOST}`,
  LANDING_CANONICAL_URL: `https://${PLACEHOLDER_HOST}/`,
} as const;

/**
 * Story 21.28: what a search result and a shared link show. One source for
 * the `<title>`, the meta description, the Open Graph and Twitter tags and the
 * JSON-LD, so they never drift apart. Croatian, on the search intent.
 * Story 22.7: retargeted at individuals first (anyone who works shifts, free),
 * on `turnus kalendar`, `raspored smjena` and `kalendar smjena`; DVD-ovi and
 * companies are the page's secondary section.
 */
export const PAGE_TITLE = 'Besplatni kalendar smjena i turnusa · Smjenko';
export const PAGE_DESCRIPTION =
  'Besplatni turnus kalendar za sve koji rade u smjenama: upiši svoj raspored smjena i gledaj kalendar smjena na mobitelu, s podsjetnicima i satima.';
/** The Open Graph image: 1200 x 630, rendered from the brand by `og/render.ts`. */
export const OG_IMAGE = 'og-image.png';
export const OG_IMAGE_ALT = 'Smjenko: znak i natpis Raspored smjena, turnus i zamjene na jednom mjestu';
/** Written into the build, moved out of the web root by the image. */
export const REDIRECT_FILE = join('_server', 'www-redirect.conf');

/**
 * Story 22.5: what marks a committed placeholder (the two `legal/*.md` texts
 * and the provider line of a plain build). Case-blind; a production build
 * refuses any legal input that carries it.
 */
export const LEGAL_PLACEHOLDER_MARK = 'Privremeni tekst, nije za objavu';
export const PROVIDER_PLACEHOLDER = `Pružatelj usluge: ${LEGAL_PLACEHOLDER_MARK.toLowerCase()}.`;
/** The longest provider line: one line of the footer, not a text. */
export const MAX_PROVIDER_LINE = 400;
export const LEGAL_DIR = join(here, 'legal');

/** Story 22.5: the two legal pages, each from its input, served at `/<slug>`. */
export const LEGAL_PAGES = [
  { input: 'LANDING_TERMS_FILE', slug: 'uvjeti-koristenja', placeholder: 'uvjeti-koristenja.placeholder.md' },
  { input: 'LANDING_PRIVACY_FILE', slug: 'privatnost', placeholder: 'privatnost.placeholder.md' },
] as const;
export type LegalSlug = (typeof LEGAL_PAGES)[number]['slug'];

export interface LegalText {
  /** Where it was read from: the input's file, or the committed placeholder. */
  readonly source: string;
  readonly placeholder: boolean;
  readonly document: LegalDocument;
}

/** The two Outfit subsets the app ships (`@fontsource-variable/outfit` 5.3.0). */
export const FONT_FILES = ['outfit-latin-wght-normal.woff2', 'outfit-latin-ext-wght-normal.woff2'] as const;
/** Copied as they are from the app's `public/`, never redrawn (story 21.24). */
export const ICON_FILES = ['favicon.svg', 'favicon.ico', 'apple-touch-icon-180x180.png'] as const;

export const FONT_DIR = join(here, 'node_modules', '@fontsource-variable', 'outfit', 'files');
export const WEB_PUBLIC = join(here, '..', 'web', 'public');
export const SOURCE_DIR = join(here, 'src');
export const DEFAULT_OUT_DIR = join(here, 'dist');

/**
 * Names that are never a real public address (RFC 2606, RFC 6761), each with
 * its subdomains: refused in a production build, in every URL and in the
 * address's domain. A trailing dot is stripped first, so `example.invalid.`
 * is refused as `example.invalid`.
 */
export const RESERVED_DOMAINS = ['invalid', 'test', 'example', 'localhost', 'example.com', 'example.org', 'example.net'] as const;

/** The local part has no `%`, no leading or trailing dot and no `..`; the
 *  domain is DNS labels ending in a letter-only TLD (never an IP literal). */
const EMAIL =
  /^[A-Za-z0-9_+-]+(?:\.[A-Za-z0-9_+-]+)*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/;

export class LandingInputError extends Error {
  readonly input: string;
  constructor(input: string, reason: string) {
    super(`${input}: ${reason}`);
    this.name = 'LandingInputError';
    this.input = input;
  }
}

export interface LandingInputs {
  readonly appUrl: string;
  readonly contactEmail: string;
  readonly signupUrl: string | null;
  /** The canonical origin with its trailing slash, e.g. `https://<domain>/`. */
  readonly canonicalUrl: string;
  /** Story 21.28: `index, follow` only when `LANDING_INDEXABLE` says so. */
  readonly indexable?: boolean;
  /** Story 22.5: the footer's provider identification (plain text, escaped where it lands). */
  readonly providerLine?: string;
}

export interface BuildOptions {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly production: boolean;
  readonly outDir?: string;
  /**
   * Hostnames exempt from the reserved-name refusal in production. For tests
   * only (so they never need a real-looking domain); the CLI never sets it.
   */
  readonly allowReservedHosts?: readonly string[];
  /** The build time, for the sitemap's `lastmod` (UTC date). Defaults to now. */
  readonly now?: Date;
}

export interface BuildResult {
  readonly outDir: string;
  readonly inputs: LandingInputs;
  /** Story 22.5: the two legal texts the pages were rendered from. */
  readonly legal: Readonly<Record<LegalSlug, LegalText>>;
  readonly stylesheet: string;
  readonly fonts: readonly string[];
}

function bare(hostname: string): string {
  return hostname.toLowerCase().replace(/\.$/, '');
}

export function isReservedHost(hostname: string): boolean {
  const host = bare(hostname);
  return RESERVED_DOMAINS.some((reserved) => host === reserved || host.endsWith(`.${reserved}`));
}

export function isLoopbackHost(hostname: string): boolean {
  const host = bare(hostname);
  return (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host) ||
    host === '0.0.0.0' ||
    host === '[::1]' ||
    host === '[::]'
  );
}

/** Production's refusal: a reserved name or a loopback, unless a test exempted the name. */
function refusedInProduction(hostname: string, allow: readonly string[]): boolean {
  if (isLoopbackHost(hostname)) return true;
  return isReservedHost(hostname) && !allow.includes(bare(hostname));
}

function valueOf(env: BuildOptions['env'], name: string): string | null {
  const value = env[name]?.trim();
  return value ? value : null;
}

/** A checked URL, normalized by WHATWG parsing. */
export function checkUrl(input: string, raw: string, production: boolean, allow: readonly string[] = []): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new LandingInputError(input, 'is not an absolute URL');
  }
  if (url.username !== '' || url.password !== '') {
    throw new LandingInputError(input, 'must not carry a user name or password');
  }
  if (url.protocol === 'http:') {
    if (production || !isLoopbackHost(url.hostname)) {
      throw new LandingInputError(input, 'must be https: (plain http: only to a loopback host outside production)');
    }
  } else if (url.protocol !== 'https:') {
    throw new LandingInputError(input, `must be https:, not ${url.protocol}`);
  }
  if (production && refusedInProduction(url.hostname, allow)) {
    throw new LandingInputError(input, 'is a reserved, placeholder or loopback name, refused in production');
  }
  return url.href;
}

export function checkEmail(input: string, raw: string, production: boolean, allow: readonly string[] = []): string {
  if (raw.length > 254 || !EMAIL.test(raw)) {
    throw new LandingInputError(input, 'is not an e-mail address (local@domain.tld)');
  }
  const domain = raw.slice(raw.indexOf('@') + 1);
  if (production && refusedInProduction(domain, allow)) {
    throw new LandingInputError(input, 'is a reserved, placeholder or loopback domain, refused in production');
  }
  return raw;
}

/**
 * The canonical origin (story 21.28): a checked URL that is a bare origin (the
 * path `/`, no query and no fragment, even an empty one) and whose host does
 * not start with `www.` (the image redirects `www.` TO it, so it would loop).
 */
export function checkCanonical(input: string, raw: string, production: boolean, allow: readonly string[] = []): string {
  const href = checkUrl(input, raw, production, allow);
  const url = new URL(href);
  if (href !== `${url.origin}/`) {
    throw new LandingInputError(input, 'must be a bare origin (https://host/, no path, query or fragment)');
  }
  if (bare(url.hostname).startsWith('www.')) {
    throw new LandingInputError(input, 'must not be a www. host (www. is redirected to it)');
  }
  return href;
}

/**
 * `LANDING_INDEXABLE`, trimmed and case-blind: `1`/`true` yes; unset, empty,
 * `0`/`false` no; anything else refused. A plain build may set it too (CI's
 * checks of the indexable page); its placeholder canonical is never deployed.
 */
export function readIndexable(env: BuildOptions['env']): boolean {
  const raw = valueOf(env, 'LANDING_INDEXABLE');
  if (raw === null || raw === '0' || raw.toLowerCase() === 'false') return false;
  if (raw === '1' || raw.toLowerCase() === 'true') return true;
  throw new LandingInputError('LANDING_INDEXABLE', 'must be 1, true, 0, false or unset');
}

const carriesMark = (text: string): boolean => text.toLowerCase().includes(LEGAL_PLACEHOLDER_MARK.toLowerCase());

/**
 * Story 22.5: `LANDING_PROVIDER_LINE`, one line of plain text. A plain build
 * without it uses `PROVIDER_PLACEHOLDER`; production refuses it missing or
 * carrying the placeholder mark.
 */
export function readProviderLine(env: BuildOptions['env'], production: boolean): string {
  const raw = valueOf(env, 'LANDING_PROVIDER_LINE');
  if (raw === null) {
    if (production) throw new LandingInputError('LANDING_PROVIDER_LINE', 'is missing, required in production');
    return PROVIDER_PLACEHOLDER;
  }
  // Control characters (a pasted newline or tab included) never reach the page.
  if (/[\p{Cc}\u2028\u2029]/u.test(raw)) {
    throw new LandingInputError('LANDING_PROVIDER_LINE', 'must be one line of text, with no control character');
  }
  if (raw.length > MAX_PROVIDER_LINE) {
    throw new LandingInputError('LANDING_PROVIDER_LINE', `is longer than ${String(MAX_PROVIDER_LINE)} characters`);
  }
  if (production && carriesMark(raw)) {
    throw new LandingInputError('LANDING_PROVIDER_LINE', 'is the placeholder, refused in production');
  }
  return raw;
}

/**
 * Story 22.5: one legal text. The input names a Markdown file (absolute, or
 * relative to `INIT_CWD`, the directory pnpm was run from, else the process's
 * own). A plain build without it reads the committed placeholder. Production
 * refuses it missing, unreadable, inside this repository, empty, carrying the
 * placeholder mark or malformed; every refusal names the input.
 */
export function readLegalText(
  env: BuildOptions['env'],
  page: (typeof LEGAL_PAGES)[number],
  production: boolean,
): LegalText {
  const raw = valueOf(env, page.input);
  if (raw === null && production) throw new LandingInputError(page.input, 'is missing, required in production');
  const path = raw === null ? join(LEGAL_DIR, page.placeholder) : resolve(valueOf(env, 'INIT_CWD') ?? process.cwd(), raw);
  let text: string;
  let real: string;
  try {
    real = realpathSync(path);
    text = readFileSync(real, 'utf8');
  } catch {
    throw new LandingInputError(page.input, 'is not a readable file');
  }
  if (production && (real === REPO_ROOT || real.startsWith(`${REPO_ROOT}${sep}`))) {
    throw new LandingInputError(page.input, 'is inside the repository; keep the text outside it, so it is never committed');
  }
  if (text.trim() === '') throw new LandingInputError(page.input, 'is empty');
  const placeholder = raw === null || carriesMark(text);
  if (production && placeholder) throw new LandingInputError(page.input, 'is the placeholder, refused in production');
  // Review of 22.5: a `[datum]` left in the text is an unfilled blank, not a link.
  const blank = production ? /\[[^\]\n]*\](?!\()/.exec(text) : null;
  if (blank !== null) {
    const line = text.slice(0, blank.index).split('\n').length;
    throw new LandingInputError(page.input, `line ${String(line)}: ${blank[0]} is a blank to fill in before publishing`);
  }
  try {
    return { source: real, placeholder, document: renderLegalMarkdown(text) };
  } catch (error) {
    if (error instanceof MarkdownError) throw new LandingInputError(page.input, error.message);
    throw error;
  }
}

/** Reads and checks the inputs. Throws a `LandingInputError` naming the input. */
export function readInputs(env: BuildOptions['env'], production: boolean, allow: readonly string[] = []): LandingInputs {
  const app = valueOf(env, 'LANDING_APP_URL');
  const email = valueOf(env, 'LANDING_CONTACT_EMAIL');
  const signup = valueOf(env, 'LANDING_SIGNUP_URL');
  const canonical = valueOf(env, 'LANDING_CANONICAL_URL');
  if (production && app === null) throw new LandingInputError('LANDING_APP_URL', 'is missing, required in production');
  if (production && email === null) {
    throw new LandingInputError('LANDING_CONTACT_EMAIL', 'is missing, required in production');
  }
  return {
    appUrl: checkUrl('LANDING_APP_URL', app ?? PLACEHOLDERS.LANDING_APP_URL, production, allow),
    contactEmail: checkEmail('LANDING_CONTACT_EMAIL', email ?? PLACEHOLDERS.LANDING_CONTACT_EMAIL, production, allow),
    signupUrl: signup === null ? null : checkUrl('LANDING_SIGNUP_URL', signup, production, allow),
    indexable: readIndexable(env),
    canonicalUrl: (() => {
      if (production && canonical === null) {
        throw new LandingInputError('LANDING_CANONICAL_URL', 'is missing, required in production');
      }
      return checkCanonical('LANDING_CANONICAL_URL', canonical ?? PLACEHOLDERS.LANDING_CANONICAL_URL, production, allow);
    })(),
    // Story 22.5: after the URLs and the address, so their refusals come first.
    providerLine: readProviderLine(env, production),
  };
}

function hashed(name: string, bytes: Buffer): string {
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 10);
  const dot = name.lastIndexOf('.');
  return `${name.slice(0, dot)}-${hash}${name.slice(dot)}`;
}

/**
 * The JSON-LD data block (story 21.28): `SoftwareApplication` (no `offers`)
 * and `Organization`. Data, never executed: a browser runs no script of type
 * `application/ld+json`, so the CSP's `default-src 'none'` stays. Indented, so
 * no `}}` appears, and `<`, `>` and `&` written as JSON escapes, so the block
 * can never close its element or read as markup.
 */
export function jsonLd(inputs: LandingInputs): string {
  const origin = new URL(inputs.canonicalUrl).origin;
  const organization = `${origin}/#organizacija`;
  const data = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': organization,
        name: 'Smjenko',
        url: inputs.canonicalUrl,
        logo: `${origin}/apple-touch-icon-180x180.png`,
      },
      {
        '@type': 'SoftwareApplication',
        '@id': `${origin}/#aplikacija`,
        name: 'Smjenko',
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        description: PAGE_DESCRIPTION,
        url: inputs.canonicalUrl,
        inLanguage: 'hr',
        image: `${origin}/${OG_IMAGE}`,
        publisher: { '@id': organization },
      },
    ],
  };
  return JSON.stringify(data, null, 2)
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
    .replaceAll('&', '\\u0026')
    .replaceAll('\n', '\n      ');
}

/**
 * `robots.txt`: everything allowed (a crawler must fetch the page to read its
 * `noindex`). The sitemap is named, at the canonical origin, only when the
 * page is indexable: a staging page advertises nothing.
 */
export function robotsTxt(inputs: LandingInputs): string {
  const sitemap = inputs.indexable === true ? `\nSitemap: ${new URL(inputs.canonicalUrl).origin}/sitemap.xml\n` : '';
  return `User-agent: *\nAllow: /\n${sitemap}`;
}

/** `sitemap.xml`: the one page, `lastmod` the build's UTC date. */
export function sitemapXml(inputs: LandingInputs, now: Date): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    '  <url>',
    `    <loc>${escapeHtml(inputs.canonicalUrl)}</loc>`,
    `    <lastmod>${now.toISOString().slice(0, 10)}</lastmod>`,
    '  </url>',
    '</urlset>',
    '',
  ].join('\n');
}

/**
 * The image's `www.` redirect (story 21.28), included in its server block: a
 * request whose `Host` starts with `www.` is answered 301 to the canonical
 * origin, the path and query kept. The origin is a parsed URL's, so it holds
 * no space, quote, `;`, `$` or brace; checked again here before it lands in
 * nginx's config.
 */
export function wwwRedirect(inputs: LandingInputs): string {
  const origin = new URL(inputs.canonicalUrl).origin;
  if (!/^https?:\/\/[a-z0-9.\-[\]:]+$/.test(origin)) throw new Error(`landing: ${origin} cannot be written into nginx`);
  return [
    '# Generated by apps/landing/build.ts from LANDING_CANONICAL_URL (story 21.28).',
    '# A request for www.<host> is sent to the canonical origin, path and query kept.',
    'if ($host ~* ^www\\.) {',
    `    return 301 ${origin}$request_uri;`,
    '}',
    '',
  ].join('\n');
}

const SIGNUP_BLOCK = /<!-- signup -->([\s\S]*?)<!-- \/signup -->/g;
/** Story 22.5: drawn only while signup is closed (today's *Javi se*), the signup block's other half. */
const NOSIGNUP_BLOCK = /<!-- nosignup -->([\s\S]*?)<!-- \/nosignup -->/g;

/**
 * Fills one page's placeholders. Every `{{…}}` must be filled; an unknown one
 * is a build error. `legal` (story 22.5) fills a legal page's title and body:
 * the body is `markdown.ts`'s output, already escaped, so it is the one value
 * written as it is.
 */
export function renderPage(
  template: string,
  inputs: LandingInputs,
  assets: { stylesheet: string; font: string },
  legal?: LegalDocument,
): string {
  const withSignup = template
    .replace(SIGNUP_BLOCK, (_, block: string) => (inputs.signupUrl === null ? '' : block))
    .replace(NOSIGNUP_BLOCK, (_, block: string) => (inputs.signupUrl === null ? block : ''));
  const values: Record<string, string> = {
    PROVIDER_LINE: escapeHtml(inputs.providerLine ?? PROVIDER_PLACEHOLDER),
    ...(legal === undefined ? {} : { LEGAL_TITLE: escapeHtml(legal.title), LEGAL_BODY: legal.html }),
    APP_URL: escapeHtml(inputs.appUrl),
    CONTACT_EMAIL: escapeHtml(inputs.contactEmail),
    MAILTO: escapeHtml(`mailto:${inputs.contactEmail}`),
    SIGNUP_URL: escapeHtml(inputs.signupUrl ?? ''),
    TITLE: escapeHtml(PAGE_TITLE),
    DESCRIPTION: escapeHtml(PAGE_DESCRIPTION),
    CANONICAL_URL: escapeHtml(inputs.canonicalUrl),
    ROBOTS: inputs.indexable === true ? 'index, follow, max-image-preview:large' : 'noindex, nofollow',
    OG_IMAGE_URL: escapeHtml(`${new URL(inputs.canonicalUrl).origin}/${OG_IMAGE}`),
    OG_IMAGE_ALT: escapeHtml(OG_IMAGE_ALT),
    JSON_LD: jsonLd(inputs),
    STYLESHEET: escapeHtml(`/assets/${assets.stylesheet}`),
    FONT_PRELOAD: escapeHtml(`/assets/${assets.font}`),
  };
  return withSignup.replace(/\{\{([A-Z_]+)\}\}/g, (match, name: string) => {
    const value = values[name];
    if (value === undefined) throw new Error(`landing: unknown placeholder ${match}`);
    return value;
  });
}

/**
 * The output directory must be a build output: never the filesystem root, the
 * repository or one of this package's ancestors, and, when it exists, empty or
 * holding a previous build's `index.html`. Anything else is refused, never
 * deleted.
 */
export function checkOutDir(outDir: string): string {
  const target = resolve(outDir);
  const parent = dirname(target);
  if (target === parent || target === REPO_ROOT || `${here}${sep}`.startsWith(`${target}${sep}`)) {
    throw new Error(`landing: refusing to build into ${target}: not a build output directory`);
  }
  if (existsSync(target)) {
    const entries = readdirSync(target);
    if (entries.length > 0 && !entries.includes('index.html')) {
      throw new Error(`landing: refusing to replace ${target}: it is not empty and holds no index.html`);
    }
  }
  return target;
}

export function buildLanding({
  env,
  production,
  outDir = DEFAULT_OUT_DIR,
  allowReservedHosts = [],
  now = new Date(),
}: BuildOptions): BuildResult {
  // 1. Every input, and the output directory, checked before anything is written.
  const inputs = readInputs(env, production, allowReservedHosts.map((host) => host.toLowerCase().replace(/\.$/, '')));
  const legal = Object.fromEntries(LEGAL_PAGES.map((page) => [page.slug, readLegalText(env, page, production)])) as Record<
    LegalSlug,
    LegalText
  >;
  const target = checkOutDir(outDir);
  const icons = ICON_FILES.map((icon) => ({ icon, bytes: readFileSync(join(WEB_PUBLIC, icon)) }));
  const ogImage = readFileSync(join(SOURCE_DIR, OG_IMAGE));

  // 2. Fonts: byte-identical copies, named by their hash.
  const fonts = FONT_FILES.map((file) => {
    const bytes = readFileSync(join(FONT_DIR, file));
    return { file, bytes, name: hashed(file, bytes) };
  });

  // 3. The stylesheet points at the hashed fonts (beside it in /assets/), then is hashed itself.
  let css = readFileSync(join(SOURCE_DIR, 'styles.css'), 'utf8');
  for (const font of fonts) {
    const reference = `url(./fonts/${font.file})`;
    if (!css.includes(reference)) throw new Error(`landing: styles.css does not reference ${font.file}`);
    css = css.replaceAll(reference, `url(${font.name})`);
  }
  const cssBytes = Buffer.from(css, 'utf8');
  const stylesheet = hashed('styles.css', cssBytes);
  const latin = fonts[0];
  if (latin === undefined) throw new Error('landing: no font');
  const assets = { stylesheet, font: latin.name };

  const pages = ['index.html', '404.html'].map((page) => ({
    page,
    html: renderPage(readFileSync(join(SOURCE_DIR, page), 'utf8'), inputs, assets),
  }));
  // Story 22.5: each legal page is `legal.html` around its rendered text.
  const legalTemplate = readFileSync(join(SOURCE_DIR, 'legal.html'), 'utf8');
  for (const { slug } of LEGAL_PAGES) {
    pages.push({ page: `${slug}.html`, html: renderPage(legalTemplate, inputs, assets, legal[slug].document) });
  }

  // 4. Written only now, into a sibling directory, then swapped into place: a
  //    build that fails while writing leaves the previous output untouched.
  mkdirSync(dirname(target), { recursive: true });
  const staging = mkdtempSync(join(dirname(target), `.${basename(target)}.building-`));
  try {
    mkdirSync(join(staging, 'assets'));
    for (const { page, html } of pages) writeFileSync(join(staging, page), html);
    writeFileSync(join(staging, 'assets', stylesheet), cssBytes);
    for (const font of fonts) writeFileSync(join(staging, 'assets', font.name), font.bytes);
    for (const { icon, bytes } of icons) writeFileSync(join(staging, icon), bytes);
    writeFileSync(join(staging, OG_IMAGE), ogImage);
    writeFileSync(join(staging, 'robots.txt'), robotsTxt(inputs));
    writeFileSync(join(staging, 'sitemap.xml'), sitemapXml(inputs, now));
    mkdirSync(join(staging, dirname(REDIRECT_FILE)));
    writeFileSync(join(staging, REDIRECT_FILE), wwwRedirect(inputs));
    rmSync(target, { recursive: true, force: true });
    renameSync(staging, target);
  } catch (error) {
    rmSync(staging, { recursive: true, force: true });
    throw error;
  }

  return { outDir: target, inputs, legal, stylesheet, fonts: fonts.map((font) => font.name) };
}

const invokedDirectly = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (invokedDirectly) {
  const production = process.argv.includes('--production');
  try {
    const result = buildLanding({ env: process.env, production });
    const signup = result.inputs.signupUrl === null ? 'closed' : 'open';
    const placeholders =
      result.inputs.contactEmail.endsWith(`@${PLACEHOLDER_HOST}`) || Object.values(result.legal).some((text) => text.placeholder)
        ? ' (placeholders)'
        : '';
    process.stdout.write(
      `landing: built ${basename(result.outDir)}/${placeholders}, signup ${signup}, ${production ? 'production' : 'plain'} build\n`,
    );
  } catch (error) {
    console.error(error instanceof LandingInputError ? `landing: refused, ${error.message}` : error);
    process.exitCode = 1;
  }
}
