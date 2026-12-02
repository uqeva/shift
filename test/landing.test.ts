import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import {
  buildLanding,
  checkOutDir,
  escapeHtml,
  FONT_FILES,
  ICON_FILES,
  jsonLd,
  LandingInputError,
  LEGAL_PAGES,
  LEGAL_PLACEHOLDER_MARK,
  OG_IMAGE,
  PAGE_DESCRIPTION,
  PAGE_TITLE,
  PROVIDER_PLACEHOLDER,
  robotsTxt,
  sitemapXml,
  wwwRedirect,
  type BuildResult,
  type LandingInputs,
} from '../apps/landing/build.ts';
import { checkLinkTarget, MarkdownError, renderLegalMarkdown } from '../apps/landing/markdown.ts';
import { rawToken, type Theme } from './theme-css.ts';

/**
 * STORY 21.21 (AD-28): Smjenko's public page (`apps/landing`) and its image
 * (`deploy/landing`). DB-free. What needs no browser and no container is held
 * here: the built page's static checks (AD-28's list), the signup gate, the
 * production refusals (the spec's I/O matrix), the tokens equal to the app's
 * in both themes, the font and the mark identical to the app's, the 150 kB
 * static budget, the image's files and the CI job. The image itself is probed
 * by `scripts/ci/probe-landing-image.sh` and the page checked in Chromium by
 * `apps/landing/check/page.spec.ts`, both in CI's `landing-image` job.
 */

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const read = (...path: string[]): string => readFileSync(join(repoRoot, ...path), 'utf8');
const landing = (...path: string[]): string => join(repoRoot, 'apps', 'landing', ...path);

const scratch = mkdtempSync(join(tmpdir(), 'shift-landing-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

/**
 * The production values the tests build with. Reserved names (RFC 2606), so
 * nothing here looks like a real domain; production refuses them unless a test
 * exempts them, which only these helpers do (`allowReservedHosts`, never set by
 * the CLI). The refusals below are built WITHOUT the exemption where it matters.
 */
/**
 * Story 22.5: the legal texts a production build takes, written for the tests
 * outside the repository (production refuses a text inside it). Neutral: no
 * name, address or number of anyone.
 */
const TERMS_TEXT = '# Uvjeti korištenja\n\nUslugu pruža Primjer d.o.o.\n\n## 1. Usluga\n\n- Prvo pravilo.\n- Drugo pravilo.\n';
const PRIVACY_TEXT =
  '# Izjava o privatnosti\n\nVoditelj obrade je Primjer d.o.o., [pisi@example.com](mailto:pisi@example.com).\n\n## Podaci\n\n| Podaci | Svrha |\n| --- | --- |\n| E-pošta | prijava |\n';
const legalFile = (name: string, text: string): string => {
  const path = join(scratch, name);
  writeFileSync(path, text);
  return path;
};
const PRODUCTION = {
  LANDING_APP_URL: 'https://app.example.com',
  LANDING_CONTACT_EMAIL: 'pilot@example.com',
  LANDING_CANONICAL_URL: 'https://example.com',
  LANDING_TERMS_FILE: legalFile('terms.md', TERMS_TEXT),
  LANDING_PRIVACY_FILE: legalFile('privacy.md', PRIVACY_TEXT),
  LANDING_PROVIDER_LINE: 'Pružatelj: Primjer d.o.o., Ulica 1, Grad',
};
/** Story 21.28: the sitemap's `lastmod` is the build's UTC date; the tests fix it. */
const NOW = new Date('2026-11-26T23:30:00Z');
const ALLOW = ['app.example.com', 'example.com'];

let builds = 0;
function build(
  env: Record<string, string>,
  production = false,
): { result: BuildResult; html: string; notFound: string; terms: string; privacy: string; css: string } {
  builds += 1;
  const outDir = join(scratch, `dist-${builds}`);
  const result = buildLanding({ env, production, outDir, allowReservedHosts: ALLOW, now: NOW });
  return {
    result,
    html: readFileSync(join(outDir, 'index.html'), 'utf8'),
    notFound: readFileSync(join(outDir, '404.html'), 'utf8'),
    terms: readFileSync(join(outDir, 'uvjeti-koristenja.html'), 'utf8'),
    privacy: readFileSync(join(outDir, 'privatnost.html'), 'utf8'),
    css: readFileSync(join(outDir, 'assets', result.stylesheet), 'utf8'),
  };
}

/** Builds into a fresh directory that must stay unwritten; returns the refusal. */
function refusal(env: Record<string, string>, production: boolean, allow: string[] = ALLOW): LandingInputError {
  builds += 1;
  const outDir = join(scratch, `refused-${builds}`);
  let caught: unknown;
  try {
    buildLanding({ env, production, outDir, allowReservedHosts: allow });
  } catch (error) {
    caught = error;
  }
  expect(existsSync(outDir), 'a refused build writes nothing').toBe(false);
  expect(caught).toBeInstanceOf(LandingInputError);
  return caught as LandingInputError;
}

const plain = build({});
const pages = {
  'index.html': plain.html,
  '404.html': plain.notFound,
  // Story 22.5: the two legal pages, from the committed placeholders.
  'uvjeti-koristenja.html': plain.terms,
  'privatnost.html': plain.privacy,
};

/** A page's markup without its comments (they quote what they forbid). */
const markup = (html: string): string => html.replace(/<!--[\s\S]*?-->/g, '');

/** Story 21.28: the JSON-LD data block's text, and the markup without it. */
const LD_BLOCK = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g;
const ldBlocks = (html: string): string[] => [...markup(html).matchAll(LD_BLOCK)].map((match) => match[1]!);
const withoutLd = (html: string): string => markup(html).replace(LD_BLOCK, '');

/** The origins a text names. */
const originsOf = (text: string): Set<string> =>
  new Set([...text.matchAll(/\b[a-z][a-z0-9+.-]*:\/\/[^\s"'<>)]+/gi)].map((match) => new URL(match[0]).origin));

// ------------------------------------------------------------- AD-28's list

describe('the built page holds AD-28 static checks', () => {
  for (const [name, html] of Object.entries(pages)) {
    describe(name, () => {
      const page = withoutLd(html);

      it('has no executable script, no inline handler, no style attribute or element, and no frame', () => {
        // Story 21.28: the one script element is index.html's JSON-LD data
        // block, which a browser never runs; nothing else is a script.
        expect(ldBlocks(html)).toHaveLength(name === 'index.html' ? 1 : 0);
        expect(page).not.toMatch(/<script/i);
        expect(page).not.toMatch(/\son[a-z]+\s*=/i);
        expect(page).not.toMatch(/\sstyle\s*=/i);
        expect(page).not.toMatch(/<style/i);
        expect(page).not.toMatch(/<(iframe|object|embed|form)\b/i);
        expect(page).not.toMatch(/javascript:/i);
      });

      it('names no origin but the inputs (here, the placeholders)', () => {
        // The canonical origin (story 21.28) is named by the page's head only.
        expect(originsOf(page)).toEqual(
          new Set(name === 'index.html' ? ['https://app.example.invalid', 'https://example.invalid'] : ['https://app.example.invalid']),
        );
        expect(page).not.toMatch(/fonts\.(googleapis|gstatic)|cdn|analytics|gtag|plausible|matomo/i);
      });

      it('is Croatian, with one h1, headings in order, alt on every image and a skip link', () => {
        expect(page).toMatch(/<html lang="hr">/);
        expect(page.match(/<h1\b/g)).toHaveLength(1);
        const levels = [...page.matchAll(/<h([1-6])\b/g)].map((match) => Number(match[1]));
        expect(levels[0]).toBe(1);
        for (let at = 1; at < levels.length; at += 1) {
          expect(levels[at]! - levels[at - 1]!, `heading ${at}`).toBeLessThanOrEqual(1);
        }
        for (const image of page.match(/<img\b[^>]*>/g) ?? []) expect(image).toMatch(/\salt="/);
        expect(page).toMatch(/<a class="skip-link" href="#sadrzaj">Preskoči na sadržaj<\/a>/);
        expect(page).toMatch(/<main id="sadrzaj"/);
        // The mark is decorative: hidden from assistive technology.
        expect(page).toMatch(/<svg class="mark" aria-hidden="true" focusable="false"/);
      });

      it('fills every placeholder and links only its own stylesheet', () => {
        expect(page).not.toMatch(/\{\{|\}\}/);
        expect(page).toContain(`<link rel="stylesheet" href="/assets/${plain.result.stylesheet}" />`);
        expect(page).toContain('Bez kolačića i praćenja.');
      expect(page).toContain('Ova stranica ne postavlja kolačiće');
        expect(page).toContain('href="https://app.example.invalid/">Prijava</a>');
      });
    });
  }

  it('says what Smjenko is and does, for one person first, then for DVD-ovi and companies, how the pilot works, and how to ask (story 22.7)', () => {
    const page = markup(plain.html);
    expect(page).toContain('<h1 id="naslov">Besplatni kalendar smjena i turnusa za svakoga tko radi u&nbsp;smjenama</h1>');
    for (const heading of [
      'Što dobivaš',
      'Turnus kalendar',
      'Pojedinačni dani',
      'Kalendar na mobitelu',
      'Podsjetnici',
      'Sati i evidencija smjena',
      'Godišnji odmor',
      'Blagdani',
      'Za DVD-ove i tvrtke',
      'Kako ide pilot za organizacije',
      'Javi se',
    ]) {
      expect(page, heading).toMatch(new RegExp(`<h[23][^>]*>${heading}</h[23]>`));
    }
    expect(page).toContain('<em>kao na papiru</em>');
    // The personal features come before the DVD and companies section, which keeps the contact door.
    expect(page.indexOf('id="mogucnosti"')).toBeLessThan(page.indexOf('id="za-tvrtke"'));
    expect(page.indexOf('id="za-tvrtke"')).toBeLessThan(page.indexOf('id="kontakt"'));
    expect(page).toContain('<a class="button button-card" href="#kontakt">Za tvrtke: javi se</a>');
    expect(page).toContain(`<title>${PAGE_TITLE}</title>`);
    // Javi se: the address as selectable text, and a mailto: link.
    expect(page).toContain('<p class="email">kontakt@example.invalid</p>');
    expect(page).toContain('<a class="button button-ink" href="mailto:kontakt@example.invalid">Pošalji e-poruku</a>');
    expect(page).toMatch(/<footer class="site-footer">[\s\S]*Bez kolačića i praćenja\.[\s\S]*kolačiće[\s\S]*<\/footer>/);
  });

  it('names the search intent in a short Croatian title and description, individuals first (stories 21.28, 22.7)', () => {
    expect(PAGE_TITLE).toBe('Besplatni kalendar smjena i turnusa · Smjenko');
    expect(PAGE_TITLE.length).toBeLessThanOrEqual(65);
    expect(PAGE_DESCRIPTION.length).toBeLessThanOrEqual(160);
    const both = `${PAGE_TITLE} ${PAGE_DESCRIPTION}`.toLowerCase();
    for (const words of ['besplatn', 'turnus kalendar', 'raspored smjena', 'kalendar smjena', 'turnus', 'u smjenama']) {
      expect(both, words).toContain(words);
    }
    const page = markup(plain.html);
    expect(page).toContain(`<meta name="description" content="${escapeHtml(PAGE_DESCRIPTION)}" />`);
    expect(page.match(/<meta name="description"/g)).toHaveLength(1);
    // The copy carries the words too, not only the head.
    expect(page).toContain('vatrogasaca');
    expect(page).toContain('evidencija smjena');
    expect(page).toContain('kalendar smjena');
  });

  it('every link says where it goes: no empty or generic link text', () => {
    const page = withoutLd(plain.html);
    for (const match of page.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)) {
      const text = match[1]!.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, '').trim();
      expect(text.length, match[0]).toBeGreaterThan(2);
      expect(text.toLowerCase(), match[0]).not.toMatch(/^(ovdje|klikni|više|link|ovo)$/);
    }
  });


  it('keeps the stylesheet to its own origin: no @import, no external url(), only the hashed fonts', () => {
    const css = plain.css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).not.toMatch(/@import|https?:/);
    const urls = [...css.matchAll(/url\(([^)]+)\)/g)].map((match) => match[1]);
    expect(urls.sort()).toEqual([...plain.result.fonts].sort());
  });
});

// ------------------------------------------------------------- the signup gate

describe('the signup door is drawn only when LANDING_SIGNUP_URL is set (D-S5; stories 22.5, 22.7, UX-DR89)', () => {
  const FREE_LINE = /<p class="free-line">\s*Osobni račun je besplatan, za jednu osobu: upišeš svoj turnus/;

  it('is absent by default, in a plain and in a production build: the header and the hero as they were', () => {
    for (const html of [plain.html, build(PRODUCTION, true).html]) {
      const page = markup(html);
      expect(page).not.toContain('Počni besplatno');
      expect(page).not.toContain('class="text-link"');
      expect(page).not.toMatch(FREE_LINE);
      expect(page).not.toContain('Registriraj se');
      // Today's *Javi se*, in the header and the hero, *Prijava* beside it in both.
      expect(page.split('<a class="button button-ink" href="#kontakt">Javi se</a>').length - 1).toBe(2);
      expect(page).toMatch(/<a class="button button-quiet" href="https:\/\/app\.example[^"]*">Prijava<\/a>/);
      expect(page).toContain('<a class="button button-card" href="https://app.example');
    }
  });

  it('with signup open: Počni besplatno is the primary door in the header and the hero, Prijava a quiet text link beside it, and the free line', () => {
    const open = build({ LANDING_SIGNUP_URL: 'https://app.example.com/registracija' });
    const page = markup(open.html);
    const door = '<a class="button button-ink" href="https://app.example.com/registracija">Počni besplatno</a>';
    expect(page.split(door).length - 1, 'the header and the hero').toBe(2);
    expect(page.split('<a class="text-link" href="https://app.example.invalid/">Prijava</a>').length - 1, 'beside each door').toBe(2);
    expect(page).not.toContain('button-quiet');
    // The header: Prijava, then the door. The hero: the door, then Prijava.
    const header = /<nav class="nav"[\s\S]*?<\/nav>/.exec(page)?.[0] ?? '';
    expect(header.indexOf('text-link')).toBeLessThan(header.indexOf(door));
    expect(page).toContain('<a class="button button-card" href="#kontakt">Za tvrtke: javi se</a>');
    expect(page).not.toContain('>Javi se</a>');
    expect(page).not.toContain('Registriraj se');
    expect(page).not.toContain('Besplatno za sebe');
    // What a personal account does, that it is free for one person, and that organizations are set up with us.
    const free = /<p class="free-line">([\s\S]*?)<\/p>/.exec(page)?.[1]?.replace(/\s+/g, ' ') ?? '';
    for (const words of ['besplatan', 'za jednu osobu', 'svoj turnus', 'u kalendaru', 'na mobitelu', 'kalendar telefona', 'podsjetnike', 'svoje sate', 'Tvrtke i organizacije postavljamo zajedno s vama']) {
      expect(free, words).toContain(words);
    }
    for (const other of [open.notFound, open.terms, open.privacy]) expect(other).not.toContain('Počni besplatno');
  });
});

// ------------------------------------------------------------- the legal pages (story 22.5)

describe('the terms and the privacy notice: build inputs, never committed (story 22.5, P-8)', () => {
  const article = (html: string): string => /<article class="section legal">([\s\S]*?)<\/article>/.exec(html)?.[1] ?? '';

  it('a plain build renders the committed placeholders, each showing the mark, and a placeholder provider line', () => {
    expect(LEGAL_PAGES.map((page) => [page.input, page.slug])).toEqual([
      ['LANDING_TERMS_FILE', 'uvjeti-koristenja'],
      ['LANDING_PRIVACY_FILE', 'privatnost'],
    ]);
    for (const [slug, html] of [['uvjeti-koristenja', plain.terms], ['privatnost', plain.privacy]] as const) {
      expect(plain.result.legal[slug].placeholder, slug).toBe(true);
      expect(article(html), slug).toContain(`<strong>${LEGAL_PLACEHOLDER_MARK}.</strong>`);
      expect(html, slug).toMatch(/<title>[^<]+ · Smjenko<\/title>/);
    }
    expect(plain.terms).toContain('<h1 id="naslov">Uvjeti korištenja</h1>');
    expect(plain.privacy).toContain('<h1 id="naslov">Izjava o privatnosti</h1>');
    expect(plain.result.inputs.providerLine).toBe(PROVIDER_PLACEHOLDER);
    expect(PROVIDER_PLACEHOLDER.toLowerCase()).toContain(LEGAL_PLACEHOLDER_MARK.toLowerCase());
    // The committed placeholders name no one: reserved names only.
    for (const page of LEGAL_PAGES) {
      const text = read('apps', 'landing', 'legal', page.placeholder);
      expect(text).toContain(LEGAL_PLACEHOLDER_MARK);
      expect(text).not.toMatch(/OIB\s*\d|\b\d{11}\b/);
      for (const match of text.matchAll(/[\w.+-]+@([\w-]+(?:\.[\w-]+)+)/g)) expect(match[1]).toMatch(/\.invalid$/);
    }
  });

  it('every page links both legal pages in its footer and carries the provider line, escaped', () => {
    const built = build({ LANDING_PROVIDER_LINE: 'Primjer <d.o.o.> & "partneri"' });
    for (const html of [built.html, built.notFound, built.terms, built.privacy]) {
      const footer = /<footer class="site-footer">([\s\S]*?)<\/footer>/.exec(html)?.[1] ?? '';
      expect(footer).toContain('<nav class="footer-nav" aria-label="Pravne informacije">');
      expect(footer).toContain('<a href="/uvjeti-koristenja">Uvjeti korištenja</a>');
      expect(footer).toContain('<a href="/privatnost">Privatnost</a>');
      expect(footer).toContain('<p class="provider">Primjer &lt;d.o.o.&gt; &amp; &quot;partneri&quot;</p>');
    }
  });

  it('a production build renders the given texts and line, and none of the placeholder', () => {
    const built = build(PRODUCTION, true);
    expect(built.result.legal['uvjeti-koristenja'].placeholder).toBe(false);
    expect(article(built.terms)).toBe(
      '\n<h1 id="naslov">Uvjeti korištenja</h1>\n<p>Uslugu pruža Primjer d.o.o.</p>\n<h2>1. Usluga</h2>\n<ul><li>Prvo pravilo.</li><li>Drugo pravilo.</li></ul>\n      ',
    );
    expect(article(built.privacy)).toContain('<a href="mailto:pisi@example.com">pisi@example.com</a>');
    expect(article(built.privacy)).toContain(
      '<table><thead><tr><th scope="col">Podaci</th><th scope="col">Svrha</th></tr></thead><tbody><tr><td>E-pošta</td><td>prijava</td></tr></tbody></table>',
    );
    expect(built.privacy).toContain('<title>Izjava o privatnosti · Smjenko</title>');
    for (const html of [built.html, built.notFound, built.terms, built.privacy]) {
      expect(html).toContain('<p class="provider">Pružatelj: Primjer d.o.o., Ulica 1, Grad</p>');
      expect(html.toLowerCase()).not.toContain(LEGAL_PLACEHOLDER_MARK.toLowerCase());
    }
  });

  it('a relative path is read from where pnpm was run (INIT_CWD)', () => {
    const built = build({ ...PRODUCTION, INIT_CWD: scratch, LANDING_TERMS_FILE: 'terms.md' }, true);
    expect(built.result.legal['uvjeti-koristenja'].source).toBe(realpathSync(PRODUCTION.LANDING_TERMS_FILE));
  });

  it('production refuses a missing, unreadable, empty, placeholder or in-repository text, naming the input', () => {
    for (const page of LEGAL_PAGES) {
      const { [page.input]: _, ...rest } = PRODUCTION;
      expect(refusal(rest, true).message, page.input).toBe(`${page.input}: is missing, required in production`);
      expect(refusal({ ...PRODUCTION, [page.input]: join(scratch, 'nope.md') }, true).message).toBe(`${page.input}: is not a readable file`);
      expect(refusal({ ...PRODUCTION, [page.input]: scratch }, true).input).toBe(page.input);
      expect(refusal({ ...PRODUCTION, [page.input]: legalFile('empty.md', ' \n\n') }, true).message).toBe(`${page.input}: is empty`);
      const placeholder = landing('legal', page.placeholder);
      // The committed placeholder, read from inside the repository: refused for both reasons, the repository first.
      expect(refusal({ ...PRODUCTION, [page.input]: placeholder }, true).message).toMatch(new RegExp(`^${page.input}: is inside the repository`));
      // A copy outside it is still the placeholder.
      const copy = legalFile(`copy-${page.placeholder}`, readFileSync(placeholder, 'utf8').replace(LEGAL_PLACEHOLDER_MARK, LEGAL_PLACEHOLDER_MARK.toUpperCase()));
      expect(refusal({ ...PRODUCTION, [page.input]: copy }, true).message).toBe(`${page.input}: is the placeholder, refused in production`);
      // A plain build takes the copy, and still knows it for a placeholder (the CLI says so).
      expect(build({ [page.input]: copy }).result.legal[page.slug].placeholder).toBe(true);
      // Review of 22.5: a blank left to fill (`[datum]`) is refused in production, naming the line; a plain build takes it.
      const blank = legalFile(`blank-${page.placeholder}`, '# Naslov\n\nVrijede od: [datum]\n');
      expect(refusal({ ...PRODUCTION, [page.input]: blank }, true).message).toBe(
        `${page.input}: line 3: [datum] is a blank to fill in before publishing`,
      );
      expect(build({ [page.input]: blank }).result.legal[page.slug].placeholder).toBe(false);
    }
  });

  it('refuses a malformed text in every mode, naming the input and the line', () => {
    for (const [text, reason] of [
      ['Bez naslova.\n', 'line 1: the text must open with its one # heading'],
      ['## Prvo\n\nTekst.\n', 'line 1: the text must open with its one # heading'],
      ['# A\n\nTekst.\n\n# B\n', 'line 5: is a second # heading (a page has one)'],
      ['# A\n\n### C\n', 'line 3: skips a heading level (# to ###)'],
      ['# A\n\n[x](https://example.org/)\n', 'line 3: the link target "https://example.org/" is not a mailto: address or one of the site\'s pages (/, /uvjeti-koristenja, /privatnost)'],
      ['# A\n\n- a\n  - b\n', 'line 4: is a nested list, which the legal pages do not draw'],
      ['# A\n\n| a | b |\n| --- | --- |\n| 1 |\n', 'line 5: the table row has 1 cells, its header 2'],
      ['# A\n', 'line 1: has a heading and nothing else'],
      ['# A\n\nNaslov\n===\n', 'line 4: underlines a heading (=== or ---); write it as a # heading, or leave a blank line before a --- rule'],
      ['# A\n\nprvi\ndrugi\n---\n', 'line 5: underlines a heading (=== or ---); write it as a # heading, or leave a blank line before a --- rule'],
      ['# A\n\n[x](/privatnosti)\n', 'line 3: the link target "/privatnosti" is not a mailto: address or one of the site\'s pages (/, /uvjeti-koristenja, /privatnost)'],
    ] as const) {
      for (const production of [false, true]) {
        const env = production ? { ...PRODUCTION, LANDING_PRIVACY_FILE: legalFile('bad.md', text) } : { LANDING_PRIVACY_FILE: legalFile('bad.md', text) };
        expect(refusal(env, production).message, text).toBe(`LANDING_PRIVACY_FILE: ${reason}`);
      }
    }
  });

  it('production refuses a missing, multi-line, overlong or placeholder provider line, naming it', () => {
    const { LANDING_PROVIDER_LINE: _, ...rest } = PRODUCTION;
    expect(refusal(rest, true).message).toBe('LANDING_PROVIDER_LINE: is missing, required in production');
    expect(refusal({ ...PRODUCTION, LANDING_PROVIDER_LINE: PROVIDER_PLACEHOLDER }, true).message).toBe(
      'LANDING_PROVIDER_LINE: is the placeholder, refused in production',
    );
    for (const production of [false, true]) {
      expect(refusal({ ...PRODUCTION, LANDING_PROVIDER_LINE: 'Primjer\nd.o.o.' }, production).input).toBe('LANDING_PROVIDER_LINE');
      expect(refusal({ ...PRODUCTION, LANDING_PROVIDER_LINE: 'Primjer\td.o.o.' }, production).input).toBe('LANDING_PROVIDER_LINE');
      expect(refusal({ ...PRODUCTION, LANDING_PROVIDER_LINE: 'x'.repeat(401) }, production).input).toBe('LANDING_PROVIDER_LINE');
    }
  });
});

describe('the legal Markdown renderer (story 22.5)', () => {
  const body = (text: string): string => renderLegalMarkdown(text).html.split('\n').slice(1).join('\n');

  it('draws the subset the texts use: headings, paragraphs, lists, tables, strong, em, code and rules', () => {
    expect(renderLegalMarkdown('\uFEFF# Naslov *jedan*\r\n\r\nTekst').title).toBe('Naslov jedan');
    expect(body('# T\n\nprvi red\ndrugi red\n\n## Dva ##\n\n### Tri\n\n#### Četiri')).toBe(
      '<p>prvi red drugi red</p>\n<h2>Dva</h2>\n<h3>Tri</h3>\n<h4>Četiri</h4>',
    );
    expect(body('# T\n\n- **Jedan:** a\n  nastavak\n\n- _dva_ i *tri*\n\n3. treći\n4) četvrti')).toBe(
      '<ul><li><strong>Jedan:</strong> a nastavak</li><li><em>dva</em> i <em>tri</em></li></ul>\n<ol start="3"><li>treći</li><li>četvrti</li></ol>',
    );
    expect(body('# T\n\n| A | B \\| C |\n|:--|--:|\n| `x` | **y** |\n\n---')).toBe(
      '<table><thead><tr><th scope="col">A</th><th scope="col">B | C</th></tr></thead><tbody><tr><td><code>x</code></td><td><strong>y</strong></td></tr></tbody></table>\n<hr />',
    );
    expect(body('# T\n\nsnake_case_name i 2*3*4, \\*doslovno\\*')).toBe('<p>snake_case_name i 2*3*4, *doslovno*</p>');
    // A Croatian ordinal date inside a paragraph stays text; after a blank line it would be a list (review of 22.5).
    expect(body('# T\n\nOvi uvjeti stupaju na snagu\n1. siječnja 2027.')).toBe('<p>Ovi uvjeti stupaju na snagu 1. siječnja 2027.</p>');
    expect(body('# T\n\nTekst.\n\n---')).toBe('<p>Tekst.</p>\n<hr />');
  });

  it('escapes every input character, so raw HTML is text and no attribute but its own is written', () => {
    const html = body('# T\n\n<script>alert(1)</script> <b onclick="x">b</b> &amp; \'q\'\n\n<img src=x onerror=y>');
    expect(html).toBe(
      '<p>&lt;script&gt;alert(1)&lt;/script&gt; &lt;b onclick=&quot;x&quot;&gt;b&lt;/b&gt; &amp;amp; &#39;q&#39;</p>\n<p>&lt;img src=x onerror=y&gt;</p>',
    );
    expect(body('# T\n\n`<i>` **<u>**')).toBe('<p><code>&lt;i&gt;</code> <strong>&lt;u&gt;</strong></p>');
    expect(body('# <em>T</em>\n\nx')).toBe('<p>x</p>');
    expect(renderLegalMarkdown('# <em>T</em>\n\nx').html).toContain('<h1 id="naslov">&lt;em&gt;T&lt;/em&gt;</h1>');
  });

  it('links only to a mailto: address or a same-site path', () => {
    expect(body('# T\n\n[Piši](mailto:pisi@example.com) i [privatnost](/privatnost#prava)')).toBe(
      '<p><a href="mailto:pisi@example.com">Piši</a> i <a href="/privatnost#prava">privatnost</a></p>',
    );
    expect(checkLinkTarget('/#kontakt', 1)).toBe('/#kontakt');
    expect(checkLinkTarget('/uvjeti-koristenja', 1)).toBe('/uvjeti-koristenja');
    // An address with `_` keeps its href whole: emphasis never reaches inside a tag (review of 22.5).
    expect(body('# T\n\n[_pisi_](mailto:_pisi_@example.com)')).toBe('<p><a href="mailto:_pisi_@example.com"><em>pisi</em></a></p>');
    for (const target of ['https://example.org/', 'http://x', '//example.org/', 'javascript:alert(1)', 'mailto:a@b', 'mailto:a@example.com?subject=x', 'data:text/html,x', '/Privatnost', '/a/../b', 'privatnost', '/privatnosti', '/uvjeti', '/privatnost#', '/privatnost?x']) {
      expect(() => checkLinkTarget(target, 7), target).toThrow(MarkdownError);
    }
    // Parentheses inside a target never form a link: the text stays text.
    expect(body('# T\n\n[x](javascript:alert(1))')).toBe('<p>[x](javascript:alert(1))</p>');
    // A quote in a target is never a way out of the attribute: it is refused.
    expect(() => body('# T\n\n[x](/a"onclick=")')).toThrow(MarkdownError);
  });

  it('refuses a text over its size and a private-use character', () => {
    expect(() => renderLegalMarkdown(`# T\n\n${'a'.repeat(200_000)}`)).toThrow(/longer than 200000 characters/);
    expect(() => renderLegalMarkdown('# T\n\na\uE000b')).toThrow(/private-use/);
  });
});

// ------------------------------------------------------------- the I/O matrix

describe('the inputs (the I/O matrix)', () => {
  it('a plain build uses example.invalid placeholders', () => {
    expect(plain.result.inputs).toEqual({
      appUrl: 'https://app.example.invalid/',
      contactEmail: 'kontakt@example.invalid',
      canonicalUrl: 'https://example.invalid/',
      signupUrl: null,
      indexable: false,
      providerLine: PROVIDER_PLACEHOLDER,
    });
  });

  it('a production build with real inputs fills them, escaped', () => {
    const built = build({ ...PRODUCTION, LANDING_APP_URL: 'https://app.example.com/?a=1&b=2' }, true);
    expect(built.html).toContain('href="https://app.example.com/?a=1&amp;b=2">Prijava</a>');
    expect(built.html).toContain('<p class="email">pilot@example.com</p>');
    expect(built.html).toContain('href="mailto:pilot@example.com"');
    expect(built.html).not.toContain('example.invalid');
  });

  it('escapes every value', () => {
    expect(escapeHtml(`a&b<c>"d'`)).toBe('a&amp;b&lt;c&gt;&quot;d&#39;');
    // A quote in a URL is percent-encoded by parsing, so it can never close the attribute.
    const built = build({ LANDING_APP_URL: 'https://app.example.com/"><x' });
    expect(built.html).toContain('href="https://app.example.com/%22%3E%3Cx">Prijava</a>');
  });

  it('production refuses a missing or placeholder value, naming the input', () => {
    expect(refusal({}, true).input).toBe('LANDING_APP_URL');
    expect(refusal({ LANDING_APP_URL: PRODUCTION.LANDING_APP_URL }, true).input).toBe('LANDING_CONTACT_EMAIL');
    expect(refusal({ ...PRODUCTION, LANDING_APP_URL: 'https://app.example.invalid' }, true).input).toBe('LANDING_APP_URL');
    expect(refusal({ ...PRODUCTION, LANDING_CONTACT_EMAIL: 'kontakt@example.invalid' }, true).input).toBe('LANDING_CONTACT_EMAIL');
    expect(refusal({ ...PRODUCTION, LANDING_SIGNUP_URL: 'https://example.invalid/x' }, true).input).toBe('LANDING_SIGNUP_URL');
    expect(refusal({ ...PRODUCTION, LANDING_APP_URL: '   ' }, true).input).toBe('LANDING_APP_URL');
  });

  it.each([
    ['javascript:alert(1)'],
    ['ftp://app.example.com/'],
    ['https://user:secret@app.example.com/'],
    ['https://user@app.example.com/'],
    ['http://app.example.com/'],
    ['data:text/html,x'],
    ['//app.example.com/'],
    ['not a url'],
  ])('refuses the URL %s, in every input and every mode', (url) => {
    for (const input of ['LANDING_APP_URL', 'LANDING_SIGNUP_URL', 'LANDING_CANONICAL_URL']) {
      for (const production of [false, true]) {
        expect(refusal({ ...PRODUCTION, [input]: url }, production).input).toBe(input);
      }
    }
  });

  it('production refuses reserved names and loopbacks, a trailing dot ignored, in every URL and the address', () => {
    const reservedHosts = [
      'app.example.invalid.',
      'invalid',
      'app.test',
      'app.example',
      'app.localhost',
      'localhost',
      'localhost.',
      'example.com',
      'app.example.com.',
      'www.example.org',
      'example.net',
      '127.0.0.1',
      '127.1.2.3',
      '0.0.0.0',
      '[::1]',
    ];
    // The other inputs on names exempted here only, none of them under test.
    const base = {
      LANDING_APP_URL: 'https://app.example.org',
      LANDING_CONTACT_EMAIL: 'pilot@example.org',
      LANDING_CANONICAL_URL: 'https://example.org',
    };
    const exempt = ['app.example.org', 'example.org'];
    for (const host of reservedHosts) {
      for (const input of ['LANDING_APP_URL', 'LANDING_SIGNUP_URL', 'LANDING_CANONICAL_URL']) {
        expect(refusal({ ...base, [input]: `https://${host}/` }, true, exempt).input, `${input} ${host}`).toBe(input);
      }
    }
    for (const domain of ['example.invalid', 'mail.test', 'example.com', 'x.example.org', 'example.net', 'localhost.localhost']) {
      expect(refusal({ ...base, LANDING_CONTACT_EMAIL: `info@${domain}` }, true, exempt).input, domain).toBe('LANDING_CONTACT_EMAIL');
    }
    // Without the exemption, the tests' own production values are refused too.
    expect(refusal(PRODUCTION, true, []).input).toBe('LANDING_APP_URL');
    // A plain build takes the same names (they are what it builds with).
    expect(build({ LANDING_APP_URL: 'https://app.example.com./' }).result.inputs.appUrl).toBe('https://app.example.com./');
  });

  it('a refused build into an existing output leaves every file as it was', () => {
    const outDir = join(scratch, 'kept');
    buildLanding({ env: {}, production: false, outDir });
    const snapshot = (): Map<string, string> =>
      new Map(
        readdirSync(outDir, { recursive: true, withFileTypes: true })
          .filter((entry) => entry.isFile())
          .map((entry) => {
            const path = join(entry.parentPath, entry.name);
            return [path, readFileSync(path).toString('base64')] as const;
          }),
      );
    const before = snapshot();
    const indexBefore = readFileSync(join(outDir, 'index.html'));
    expect(() => buildLanding({ env: { LANDING_APP_URL: 'javascript:alert(1)' }, production: false, outDir })).toThrow(LandingInputError);
    expect(() => buildLanding({ env: {}, production: true, outDir })).toThrow(LandingInputError);
    expect(snapshot()).toEqual(before);
    expect(readFileSync(join(outDir, 'index.html')).equals(indexBefore)).toBe(true);
    // No staging directory is left beside it.
    expect(readdirSync(scratch).filter((name) => name.includes('.building-'))).toEqual([]);
  });

  it('never builds into the repository, this package, or a directory that is not a build output', () => {
    expect(() => checkOutDir(repoRoot)).toThrow(/not a build output/);
    expect(() => checkOutDir(landing())).toThrow(/not a build output/);
    expect(() => checkOutDir('/')).toThrow(/not a build output/);
    const foreign = join(scratch, 'foreign');
    mkdirSync(foreign);
    writeFileSync(join(foreign, 'keep.txt'), 'mine');
    expect(() => buildLanding({ env: {}, production: false, outDir: foreign })).toThrow(/holds no index\.html/);
    expect(readFileSync(join(foreign, 'keep.txt'), 'utf8')).toBe('mine');
    expect(checkOutDir(join(scratch, 'not-yet'))).toBe(join(scratch, 'not-yet'));
  });

  it('the mailto: link is exactly mailto: and the address shown', () => {
    const built = build({ LANDING_CONTACT_EMAIL: 'info+pilot@example.invalid' });
    const shown = /<p class="email">([^<]+)<\/p>/.exec(built.html)?.[1];
    const href = /href="(mailto:[^"]+)"/.exec(built.html)?.[1];
    expect(shown).toBe('info+pilot@example.invalid');
    expect(href).toBe(`mailto:${shown}`);
  });

  it('allows plain http: to a loopback host outside production only', () => {
    for (const url of ['http://127.0.0.1:5173/', 'http://localhost:8080/', 'http://[::1]:8080/']) {
      expect(build({ LANDING_APP_URL: url }).result.inputs.appUrl).toBe(url);
      expect(refusal({ ...PRODUCTION, LANDING_APP_URL: url }, true).input).toBe('LANDING_APP_URL');
    }
  });

  it.each([
    ['a@b'],
    ['a b@example.com'],
    ['<a>@example.com'],
    ['a@exa mple.com'],
    ['a@example.com>'],
    ['@example.com'],
    ['a@@example.com'],
    ['a@-x.com'],
    ['a%b@example.com'],
    ['.a@example.com'],
    ['a.@example.com'],
    ['a..b@example.com'],
    ['a@1.2.3.4'],
    ['a@[127.0.0.1]'],
    ['a@example.com.'],
  ])(
    'refuses the address %s, naming the input',
    (email) => {
      for (const production of [false, true]) {
        expect(refusal({ ...PRODUCTION, LANDING_CONTACT_EMAIL: email }, production).input).toBe('LANDING_CONTACT_EMAIL');
      }
    },
  );

  it('the CLI refuses with a message naming the input and a non-zero exit', async () => {
    const { spawnSync } = await import('node:child_process');
    const result = spawnSync(process.execPath, [landing('build.ts'), '--production'], {
      encoding: 'utf8',
      env: { PATH: process.env['PATH'] ?? '', LANDING_APP_URL: 'https://app.example.com', LANDING_CONTACT_EMAIL: 'pilot@example.com' },
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('LANDING_APP_URL: is a reserved');
  });

  it('scripts: build is plain, build:production refuses placeholders', () => {
    const scripts = (JSON.parse(read('apps', 'landing', 'package.json')) as { scripts: Record<string, string> }).scripts;
    expect(scripts['build']).toBe('node build.ts');
    expect(scripts['build:production']).toBe('node build.ts --production');
  });
});

// ------------------------------------------------------------- the app's identity

/** `--name: value` declarations of one block, comment-blind. */
function declarations(block: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const match of block.matchAll(/(?<![\w-])--([a-z0-9-]+):\s*([^;]+);/g)) {
    expect(found.has(match[1]!), `--${match[1]} declared twice`).toBe(false);
    found.set(match[1]!, match[2]!.trim());
  }
  return found;
}

function blockAfter(css: string, marker: string): string {
  const start = css.indexOf(marker);
  expect(start, marker).toBeGreaterThan(-1);
  const open = css.indexOf('{', start);
  let depth = 0;
  for (let at = open; at < css.length; at += 1) {
    if (css[at] === '{') depth += 1;
    if (css[at] === '}') {
      depth -= 1;
      if (depth === 0) return css.slice(open + 1, at);
    }
  }
  throw new Error(`unbalanced ${marker}`);
}

describe("the page is the app's: tokens, font and mark", () => {
  const source = read('apps', 'landing', 'src', 'styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const light = declarations(blockAfter(source, ':root {'));
  const darkMedia = blockAfter(source, '@media (prefers-color-scheme: dark) {');
  const dark = declarations(blockAfter(darkMedia, ':root {'));

  it.each([
    ['light', light],
    ['dark', dark],
  ] as [Theme, Map<string, string>][])('every %s token equals apps/web index.css', (theme, tokens) => {
    expect(tokens.size).toBeGreaterThan(20);
    for (const [name, value] of tokens) {
      expect(value, `--${name} (${theme})`).toBe(rawToken(theme, name));
    }
  });

  it('declares every dark token in light too, and changes the theme only by prefers-color-scheme', () => {
    for (const name of dark.keys()) expect(light.has(name), name).toBe(true);
    expect(source).not.toMatch(/data-theme|\.dark\b/);
  });

  it('copies Outfit 5.3.0 byte-identical, with the package unicode-ranges, and never Google', () => {
    const version = (path: string[]): string =>
      (JSON.parse(read(...path)) as { dependencies: Record<string, string> }).dependencies['@fontsource-variable/outfit']!;
    expect(version(['apps', 'landing', 'package.json'])).toBe('5.3.0');
    expect(version(['apps', 'web', 'package.json'])).toBe('5.3.0');

    const fontsource = join(repoRoot, 'apps', 'web', 'node_modules', '@fontsource-variable', 'outfit');
    const ranges = (css: string): string[] => [...css.matchAll(/unicode-range:\s*([^;]+);/g)].map((match) => match[1]!.trim()).sort();
    expect(ranges(source)).toEqual(ranges(readFileSync(join(fontsource, 'index.css'), 'utf8')));

    for (const file of FONT_FILES) {
      const built = plain.result.fonts.find((name) => name.startsWith(file.replace('.woff2', '-')));
      expect(built, file).toBeDefined();
      expect(readFileSync(join(plain.result.outDir, 'assets', built!)).equals(readFileSync(join(fontsource, 'files', file))), file).toBe(true);
    }
  });

  it("draws 21.24's mark: the same paths and colours as brand-mark.tsx, inline and decorative", () => {
    const component = read('apps', 'web', 'src', 'components', 'brand-mark.tsx');
    const paths = (text: string): string[] => [...text.matchAll(/<path stroke="([^"]+)" d="([^"]+)"/g)].map((match) => `${match[1]} ${match[2]}`);
    expect(paths(component)).toHaveLength(2);
    for (const html of Object.values(pages)) {
      expect(paths(html)).toEqual(paths(component));
      expect(html).toContain('<rect width="512" height="512" rx="112" fill="#0F172A" />');
      expect(html).toContain('x="6" y="6" width="500" height="500" rx="106" fill="none" stroke="#FFF" stroke-opacity=".16" stroke-width="12"');
    }
  });

  it('copies the icons byte-identical from apps/web/public', () => {
    for (const icon of ICON_FILES) {
      expect(readFileSync(join(plain.result.outDir, icon)).equals(readFileSync(join(repoRoot, 'apps', 'web', 'public', icon))), icon).toBe(true);
    }
  });

  it('keeps the first view, fonts included, under 150 kB (static, uncompressed)', () => {
    const first = ['index.html', 'favicon.svg', join('assets', plain.result.stylesheet), ...plain.result.fonts.map((font) => join('assets', font))];
    const bytes = first.reduce((sum, file) => sum + statSync(join(plain.result.outDir, file)).size, 0);
    expect(bytes).toBeLessThan(150_000);
    // Everything in dist is accounted for: nothing else ships.
    const everything = readdirSync(plain.result.outDir, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
    expect(everything.map((entry) => entry.name).sort()).toEqual(
      [
        '404.html',
        'index.html',
        // Story 22.5: the two legal pages.
        'privatnost.html',
        'uvjeti-koristenja.html',
        ...ICON_FILES,
        plain.result.stylesheet,
        ...plain.result.fonts,
        // Story 21.28: crawlers' files, the sharing image and the image's www. redirect.
        OG_IMAGE,
        'robots.txt',
        'sitemap.xml',
        'www-redirect.conf',
      ].sort(),
    );
  });
});

// ------------------------------------------------------------- search and sharing (story 21.28)

describe('search and sharing: the canonical origin, tags, JSON-LD, robots, sitemap, www (story 21.28)', () => {
  const production = build(PRODUCTION, true);

  it('says noindex unless LANDING_INDEXABLE is 1 or true, so staging never reaches search', () => {
    const robots = (html: string): string[] => [...markup(html).matchAll(/<meta name="robots" content="([^"]+)" \/>/g)].map((match) => match[1]!);
    expect(robots(plain.html)).toEqual(['noindex, nofollow']);
    expect(robots(production.html)).toEqual(['noindex, nofollow']);
    for (const value of ['1', 'true', 'TRUE', ' 1 ']) {
      expect(robots(build({ ...PRODUCTION, LANDING_INDEXABLE: value }, true).html), value).toEqual(['index, follow, max-image-preview:large']);
    }
    for (const value of ['', '0', 'false', 'False']) {
      expect(robots(build({ ...PRODUCTION, LANDING_INDEXABLE: value }, true).html), value).toEqual(['noindex, nofollow']);
    }
    for (const value of ['yes', '2', 'index']) {
      for (const mode of [false, true]) {
        expect(refusal({ ...PRODUCTION, LANDING_INDEXABLE: value }, mode).input, value).toBe('LANDING_INDEXABLE');
      }
    }
  });

  it('a plain build uses the example.invalid canonical origin', () => {
    expect(plain.result.inputs.canonicalUrl).toBe('https://example.invalid/');
    expect(markup(plain.html)).toContain('<link rel="canonical" href="https://example.invalid/" />');
  });

  it('links the canonical origin and carries Open Graph and Twitter tags with absolute URLs', () => {
    const page = markup(production.html);
    const tags: [string, string][] = [
      ['link rel="canonical" href', 'https://example.com/'],
      ['meta property="og:type" content', 'website'],
      ['meta property="og:locale" content', 'hr_HR'],
      ['meta property="og:site_name" content', 'Smjenko'],
      ['meta property="og:title" content', escapeHtml(PAGE_TITLE)],
      ['meta property="og:description" content', escapeHtml(PAGE_DESCRIPTION)],
      ['meta property="og:url" content', 'https://example.com/'],
      ['meta property="og:image" content', 'https://example.com/og-image.png'],
      ['meta property="og:image:type" content', 'image/png'],
      ['meta property="og:image:width" content', '1200'],
      ['meta property="og:image:height" content', '630'],
      ['meta name="twitter:card" content', 'summary_large_image'],
      ['meta name="twitter:title" content', escapeHtml(PAGE_TITLE)],
      ['meta name="twitter:description" content', escapeHtml(PAGE_DESCRIPTION)],
      ['meta name="twitter:image" content', 'https://example.com/og-image.png'],
    ];
    for (const [tag, value] of tags) {
      expect(page.split(`<${tag}="`).length - 1, tag).toBe(1);
      expect(page, tag).toContain(`<${tag}="${value}" />`);
    }
    expect(page).toMatch(/<meta property="og:image:alt" content="[^"]{20,}" \/>/);
    expect(page).toMatch(/<meta name="twitter:image:alt" content="[^"]{20,}" \/>/);
    expect(originsOf(withoutLd(production.html))).toEqual(new Set(['https://app.example.com', 'https://example.com']));
    expect(production.html).not.toContain('example.invalid');
    // The 404 page is never indexed and names no canonical.
    expect(production.notFound).toContain('<meta name="robots" content="noindex" />');
    expect(markup(production.notFound)).not.toMatch(/rel="canonical"|og:|twitter:/);
  });

  it('carries one JSON-LD block: SoftwareApplication (no offers) and Organization', () => {
    const blocks = ldBlocks(production.html);
    expect(blocks).toHaveLength(1);
    const data = JSON.parse(blocks[0]!) as { '@context': string; '@graph': Record<string, unknown>[] };
    expect(data['@context']).toBe('https://schema.org');
    const byType = new Map(data['@graph'].map((node) => [node['@type'], node]));
    expect([...byType.keys()].sort()).toEqual(['Organization', 'SoftwareApplication']);
    expect(byType.get('SoftwareApplication')).toEqual({
      '@type': 'SoftwareApplication',
      '@id': 'https://example.com/#aplikacija',
      name: 'Smjenko',
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web',
      description: PAGE_DESCRIPTION,
      url: 'https://example.com/',
      inLanguage: 'hr',
      image: 'https://example.com/og-image.png',
      publisher: { '@id': 'https://example.com/#organizacija' },
    });
    expect(byType.get('Organization')).toEqual({
      '@type': 'Organization',
      '@id': 'https://example.com/#organizacija',
      name: 'Smjenko',
      url: 'https://example.com/',
      logo: 'https://example.com/apple-touch-icon-180x180.png',
    });
    expect(originsOf(blocks[0]!)).toEqual(new Set(['https://schema.org', 'https://example.com']));
  });

  it('writes the JSON-LD so it can never close its element or read as markup', () => {
    const inputs: LandingInputs = { appUrl: 'https://a.example.com/', contactEmail: 'a@example.com', signupUrl: null, canonicalUrl: 'https://example.com/' };
    const text = jsonLd(inputs);
    expect(text).not.toMatch(/[<>&]/);
    expect(text).not.toContain('}}');
    expect(text).not.toMatch(/<\/script/i);
  });

  it('robots.txt allows everything and names the sitemap; sitemap.xml lists the page with the build date', () => {
    const out = production.result.outDir;
    // A noindex build (staging, CI) names no sitemap; the indexable one does.
    expect(readFileSync(join(out, 'robots.txt'), 'utf8')).toBe('User-agent: *\nAllow: /\n');
    const indexable = build({ ...PRODUCTION, LANDING_INDEXABLE: '1' }, true).result.outDir;
    expect(readFileSync(join(indexable, 'robots.txt'), 'utf8')).toBe('User-agent: *\nAllow: /\n\nSitemap: https://example.com/sitemap.xml\n');
    expect(readFileSync(join(out, 'sitemap.xml'), 'utf8')).toBe(
      [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        '  <url>',
        '    <loc>https://example.com/</loc>',
        '    <lastmod>2026-11-26</lastmod>',
        '  </url>',
        '</urlset>',
        '',
      ].join('\n'),
    );
    // The UTC date, whatever the local zone.
    const inputs = production.result.inputs;
    expect(sitemapXml(inputs, new Date('2026-12-31T23:59:59Z'))).toContain('<lastmod>2026-12-31</lastmod>');
    expect(sitemapXml(inputs, new Date('2027-01-01T00:00:00+01:00'))).toContain('<lastmod>2026-12-31</lastmod>');
    expect(robotsTxt(plain.result.inputs)).not.toContain('Sitemap:');
    expect(robotsTxt({ ...plain.result.inputs, indexable: true })).toContain('Sitemap: https://example.invalid/sitemap.xml');
  });

  it('writes the www. redirect for the image, to the canonical origin', () => {
    const conf = readFileSync(join(production.result.outDir, '_server', 'www-redirect.conf'), 'utf8');
    const active = conf.split('\n').filter((line) => line.trim() !== '' && !line.startsWith('#'));
    expect(active).toEqual(['if ($host ~* ^www\\.) {', '    return 301 https://example.com$request_uri;', '}']);
    expect(wwwRedirect(plain.result.inputs)).toContain('return 301 https://example.invalid$request_uri;');
    // A loopback origin in a plain build keeps its scheme and port.
    expect(wwwRedirect({ ...plain.result.inputs, canonicalUrl: 'http://127.0.0.1:8080/' })).toContain(
      'return 301 http://127.0.0.1:8080$request_uri;',
    );
  });

  it('production refuses a missing canonical origin, naming it', () => {
    const { LANDING_CANONICAL_URL: _, ...rest } = PRODUCTION;
    expect(refusal(rest, true).input).toBe('LANDING_CANONICAL_URL');
    expect(refusal({ ...PRODUCTION, LANDING_CANONICAL_URL: 'https://example.invalid' }, true).input).toBe('LANDING_CANONICAL_URL');
    expect(refusal({ ...PRODUCTION, LANDING_CANONICAL_URL: 'http://localhost:8080/' }, true).input).toBe('LANDING_CANONICAL_URL');
  });

  it.each([
    ['https://example.com/smjenko'],
    ['https://example.com/?q=1'],
    ['https://example.com/?'],
    ['https://example.com/#top'],
    ['https://example.com/#'],
    ['https://www.example.com/'],
    ['https://WWW.example.com/'],
    ['http://example.com/'],
    ['https://user@example.com/'],
    ['javascript:alert(1)'],
  ])('refuses the canonical origin %s, in every mode', (url) => {
    for (const mode of [false, true]) {
      expect(refusal({ ...PRODUCTION, LANDING_CANONICAL_URL: url }, mode, [...ALLOW, 'www.example.com']).input).toBe(
        'LANDING_CANONICAL_URL',
      );
    }
  });

  it('takes a bare origin with or without its slash, and a loopback outside production', () => {
    expect(build({ LANDING_CANONICAL_URL: 'https://example.com' }).result.inputs.canonicalUrl).toBe('https://example.com/');
    expect(build({ LANDING_CANONICAL_URL: 'https://Example.COM/' }).result.inputs.canonicalUrl).toBe('https://example.com/');
    expect(build({ LANDING_CANONICAL_URL: 'http://127.0.0.1:8080' }).result.inputs.canonicalUrl).toBe('http://127.0.0.1:8080/');
    expect(build({ LANDING_CANONICAL_URL: 'https://wwwexample.com' }).result.inputs.canonicalUrl).toBe('https://wwwexample.com/');
  });

  it('ships a 1200 x 630 PNG drawn from the brand, copied byte-identical and outside the first view', () => {
    const source = readFileSync(landing('src', OG_IMAGE));
    expect(source.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(true);
    expect([source.readUInt32BE(16), source.readUInt32BE(20)]).toEqual([1200, 630]);
    expect(source.length).toBeLessThan(300_000);
    expect(readFileSync(join(plain.result.outDir, OG_IMAGE)).equals(source)).toBe(true);
    // Its drawing uses 21.24's mark, the app's font and the claim.
    const drawing = read('apps', 'landing', 'og', 'og-image.html');
    const component = read('apps', 'web', 'src', 'components', 'brand-mark.tsx');
    const paths = (text: string): string[] => [...text.matchAll(/<path stroke="([^"]+)" d="([^"]+)"/g)].map((match) => `${match[1]} ${match[2]}`);
    expect(paths(drawing)).toEqual(paths(component));
    expect(drawing).toContain('Smjenko');
    expect(drawing).toContain('@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2');
    expect(drawing).not.toMatch(/https?:\/\//);
  });
});

// ------------------------------------------------------------- the image

const IMAGE =
  'nginxinc/nginx-unprivileged:1.30.6-alpine3.24@sha256:f5116ed4606f3eb015dd4a8e28cb9b351476dc0ad4bc6e9f93b19cec130cdf03';
const HEADERS_INCLUDE = 'include /etc/nginx/shift/security-headers.conf;';
const EXPECTED_HEADERS: [string, string][] = [
  [
    'Content-Security-Policy',
    "default-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  ],
  // This host only: includeSubDomains at the apex is the founder's later decision.
  ['Strict-Transport-Security', 'max-age=31536000'],
  ['Referrer-Policy', 'no-referrer'],
  ['X-Content-Type-Options', 'nosniff'],
  ['X-Frame-Options', 'DENY'],
  [
    'Permissions-Policy',
    'accelerometer=(), autoplay=(), camera=(), display-capture=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), midi=(), payment=(), usb=(), browsing-topics=()',
  ],
];

describe('the shift-landing image (deploy/landing)', () => {
  const dockerfile = read('deploy', 'landing', 'Dockerfile');
  const conf = read('deploy', 'landing', 'default.conf').replace(/^\s*#.*$/gm, '');
  const headers = read('deploy', 'landing', 'security-headers.conf');
  const probe = read('scripts', 'ci', 'probe-landing-image.sh');

  it("sets exactly AD-28's six headers, always, and the probe expects the same", () => {
    const lines = headers.split('\n').filter((line) => line.trim() !== '' && !line.trim().startsWith('#'));
    expect(lines).toEqual(EXPECTED_HEADERS.map(([name, value]) => `add_header ${name} "${value}" always;`));
    for (const [name, value] of EXPECTED_HEADERS) expect(probe, name).toContain(`${name}: ${value}`);
    // The same Permissions-Policy as shift-web; HSTS without includeSubDomains or preload.
    const web = read('apps', 'web', 'public', '_headers');
    expect(web).toContain(`Permissions-Policy: ${EXPECTED_HEADERS[5]![1]}`);
    const active = (text: string): string => text.split('\n').filter((line) => !line.trim().startsWith('#')).join('\n');
    expect(active(headers) + active(probe)).not.toMatch(/includeSubDomains|preload/);
  });

  it("is on shift-web's pinned base, root-owned, checked, uid 101, with a HEALTHCHECK", () => {
    expect(dockerfile.match(/^FROM .*/gm)).toEqual([`FROM ${IMAGE}`]);
    expect(read('deploy', 'web', 'Dockerfile')).toContain(`FROM ${IMAGE}`);
    expect(dockerfile).toContain('COPY --chown=root:root apps/landing/dist/ /usr/share/nginx/html/');
    expect(dockerfile).toContain('chown -R root:root /etc/nginx /var/cache/nginx /usr/share/nginx/html');
    expect(dockerfile).toContain('RUN nginx -t');
    for (const file of [
      "-name 'outfit-latin-wght-normal-*.woff2'",
      "-name 'outfit-latin-ext-wght-normal-*.woff2'",
      'test -f /usr/share/nginx/html/favicon.svg',
      'test -f /usr/share/nginx/html/favicon.ico',
      'test -f /usr/share/nginx/html/apple-touch-icon-180x180.png',
      // Story 21.28.
      'test -f /usr/share/nginx/html/og-image.png',
      'test -f /usr/share/nginx/html/robots.txt',
      'test -f /usr/share/nginx/html/sitemap.xml',
      'mv /usr/share/nginx/html/_server/www-redirect.conf /etc/nginx/shift/www-redirect.conf',
      // Story 22.5.
      'test -f /usr/share/nginx/html/uvjeti-koristenja.html',
      'test -f /usr/share/nginx/html/privatnost.html',
      'rmdir /usr/share/nginx/html/_server',
    ]) {
      expect(dockerfile, file).toContain(file);
    }
    expect(dockerfile.trim().split('\n').filter((line) => /^USER /.test(line))).toEqual(['USER root', 'USER 101']);
    expect(dockerfile).toMatch(/HEALTHCHECK [^\n]*\\\n\s+CMD wget -q -O \/dev\/null http:\/\/127\.0\.0\.1:8080\//);
  });

  it('includes the headers in the server and in every location, and has no SPA fallback', () => {
    const locations = conf.match(/location [^{]+\{/g) ?? [];
    expect(locations.length).toBeGreaterThanOrEqual(4);
    expect(conf.split(HEADERS_INCLUDE).length - 1).toBe(locations.length + 1);
    expect(conf).toContain('error_page 404 /404.html;');
    expect(conf).not.toMatch(/try_files[^;]*\/index\.html;/);
    expect(conf).toContain('try_files /index.html =404;');
    expect(conf).toMatch(/location \/assets\/ \{[^}]*add_header Cache-Control "public, max-age=31536000, immutable";/);
    expect(conf).toMatch(/location = \/404\.html \{\s*internal;/);
    expect(conf).toContain('server_tokens off;');
    // Story 21.28: the generated www. redirect, once, in the server block
    // (before any location), so its 301 carries the server's headers.
    expect(conf.split('include /etc/nginx/shift/www-redirect.conf;').length - 1).toBe(1);
    expect(conf.indexOf('include /etc/nginx/shift/www-redirect.conf;')).toBeLessThan(conf.indexOf('location '));
    expect(conf).not.toMatch(/return 301/);
    // Story 22.5: each legal page, an exact location onto its built file.
    for (const slug of ['uvjeti-koristenja', 'privatnost']) {
      expect(conf).toMatch(
        new RegExp(`location = /${slug} \\{\\s*include /etc/nginx/shift/security-headers\\.conf;\\s*add_header Cache-Control "no-cache" always;\\s*try_files /${slug}\\.html =404;\\s*\\}`),
      );
    }
    // No header but the six and Cache-Control.
    for (const match of conf.matchAll(/add_header (\S+)/g)) expect(match[1]).toBe('Cache-Control');
  });

  it('the probe runs offline, read-only, and checks uid, health, writability and 404s', () => {
    expect(probe).toContain('docker run -d --name "$name" --network none --read-only --tmpfs /tmp "$image"');
    for (const marker of [
      // Story 21.28.
      'expect /robots.txt 200 text/plain no-cache "$robots_marker"',
      'robots_marker="Sitemap: $origin/sitemap.xml"',
      "a noindex build's robots.txt names a sitemap",
      'expected $3',
      'expect /sitemap.xml 200 text/xml no-cache "<loc>$origin/</loc>"',
      'expect /og-image.png 200 image/png no-cache',
      'expect /_server/www-redirect.conf 404',
      'redirects www.probe /',
      "redirects WWW.Probe.Example '/kalendar?mjesec=2026-11&x=1'",
      'METHOD=HEAD redirects www.probe /',
      'HOST=wwwprobe expect / 200',
      '<link rel="canonical" href="\\([^"]*\\)/" />',
      // Story 22.5.
      'expect /uvjeti-koristenja 200 text/html no-cache "$legal_marker"',
      'expect /privatnost 200 text/html no-cache "$legal_marker"',
      'expect /privatnost/ 404 text/html no-cache "$missing_marker"',
      'expect / 200 text/html no-cache \'<a href="/uvjeti-koristenja">Uvjeti korištenja</a>\'',
      'expect / 200 text/html no-cache \'<a href="/privatnost">Privatnost</a>\'',
      "legal_marker='<article class=\"section legal\">'",
    ]) {
      expect(probe, marker).toContain(marker);
    }
    for (const marker of ['expect "/$font_ext" 200 font/woff2', 'expect /nope 404', 'expect /assets/nope.css 404', 'METHOD=POST', 'METHOD=HEAD', 'Content-Encoding: gzip', '304', '400', 'HEALTHCHECK', 'uid 101', 'writable by uid 101', 'Set-Cookie']) {
      expect(probe, marker).toContain(marker);
    }
  });
});

// ------------------------------------------------------------- the CI job

interface Step {
  name?: string;
  run?: string;
  uses?: string;
  env?: Record<string, string>;
}
interface Job {
  needs?: string | string[];
  steps?: Step[];
}

describe("CI's landing-image job", () => {
  const pipeline = parse(read('.github', 'workflows', 'pipeline.yml')) as { jobs: Record<string, Job> };
  const job = pipeline.jobs['landing-image'];
  const runs = (job?.steps ?? []).map((step) => step.run ?? '').join('\n');

  it('builds with placeholders, builds the image, probes it and checks it in Chromium, pushing nothing', () => {
    expect(job?.needs).toBe('quality');
    expect(runs).toContain('pnpm --filter @shift/landing build');
    expect(runs).not.toContain('build:production');
    expect(runs).not.toMatch(/LANDING_(APP_URL|CONTACT_EMAIL)=/);
    expect(runs).toContain('docker build --pull -f deploy/landing/Dockerfile -t "shift-landing:ci-$GITHUB_SHA" .');
    expect(runs).toContain('bash scripts/ci/probe-landing-image.sh "shift-landing:ci-$GITHUB_SHA" apps/landing/dist');
    expect(runs).toContain('pnpm exec playwright test -c apps/landing/playwright.config.ts');
    expect((job?.steps ?? []).some((step) => step.uses === './.github/actions/playwright')).toBe(true);
    expect(JSON.stringify(job)).not.toMatch(/docker push|registry\.sh|packages|secrets\./);
    // Published on the runner's loopback only, failing with the log when it never answers.
    expect(runs).toContain('-p "127.0.0.1:$2:8080"');
    expect(runs).toMatch(/if \[ "\$ready" != 1 \]; then[\s\S]*docker logs "\$3"[\s\S]*docker rm -f "\$3"[\s\S]*return 1/);
    // A second pass with signup open: rebuilt, its own tag, its own port.
    expect(runs).toContain('check "shift-landing:ci-$GITHUB_SHA" 8088 shift-landing-check');
    // Story 21.28: the second pass is also the indexable page.
    expect(runs).toContain('LANDING_SIGNUP_URL=https://app.example.invalid/registracija LANDING_INDEXABLE=1 pnpm --filter @shift/landing build');
    // Story 22.5: the open build draws the doors; no legal input is set here (the placeholders build).
    expect(runs).toContain("grep -q 'Počni besplatno' apps/landing/dist/index.html");
    expect(runs).toContain('LANDING_EXPECT_SIGNUP=0 check "shift-landing:ci-$GITHUB_SHA" 8088 shift-landing-check');
    expect(runs).toContain('LANDING_EXPECT_SIGNUP=1 check "shift-landing:ci-signup-$GITHUB_SHA" 8089 shift-landing-check-signup');
    expect(runs).not.toMatch(/LANDING_(TERMS_FILE|PRIVACY_FILE|PROVIDER_LINE)=/);
    expect(runs).toContain('bash scripts/ci/probe-landing-image.sh "shift-landing:ci-signup-$GITHUB_SHA" apps/landing/dist');
    expect(runs).toContain('docker build -f deploy/landing/Dockerfile -t "shift-landing:ci-signup-$GITHUB_SHA" .');
    expect(runs).toContain('check "shift-landing:ci-signup-$GITHUB_SHA" 8089 shift-landing-check-signup');
  });

  it('gates CI passed and the notify job, and ShellCheck reads the probe', () => {
    expect(pipeline.jobs['ci-passed']?.needs).toContain('landing-image');
    expect(pipeline.jobs['notify']?.needs).toContain('landing-image');
    const shellcheck = pipeline.jobs['quality']?.steps?.find((step) => step.name === 'ShellCheck')?.run ?? '';
    expect(shellcheck).toContain('scripts/ci/probe-landing-image.sh');
  });
});
