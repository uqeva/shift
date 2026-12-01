/**
 * STORY 21.28. Renders `og/og-image.html` to `src/og-image.png`, the page's
 * Open Graph and Twitter image: 1200 x 630, at device scale 1, in the
 * Chromium the repository's Playwright already installs. Run by hand when the
 * drawing changes (`pnpm --filter @shift/landing og-image`); the PNG is
 * committed, and `build.ts` copies it byte-identical. CI never runs this.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from '@playwright/test';

const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, 'og-image.html');
const target = join(here, '..', 'src', 'og-image.png');

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  // Chromium refuses a font from a file: page (no CORS on file:), so each
  // font url() is inlined as a data: URL before the drawing is loaded.
  const html = readFileSync(source, 'utf8').replace(/url\((\.\.\/node_modules\/[^)]+\.woff2)\)/g, (_, path: string) => {
    const bytes = readFileSync(join(here, path));
    return `url(data:font/woff2;base64,${bytes.toString('base64')})`;
  });
  await page.setContent(html, { waitUntil: 'load' });
  // Both subsets loaded (the latin-ext one only loads for a character it
  // covers), then checked, so a missing font fails instead of drawing a fallback.
  const loaded = await page.evaluate(async () => {
    await document.fonts.load('600 148px "Outfit Variable"', 'Smjenko ščćžđ');
    await document.fonts.ready;
    return document.fonts.check('600 148px "Outfit Variable"', 'Smjenko ščćžđ');
  });
  if (!loaded) throw new Error('og-image: Outfit did not load');
  // Nothing is clipped: the claim and the wordmark fit inside the padding.
  const overflow = await page.evaluate(() =>
    [...document.querySelectorAll('.claim, .brand')].some((element) => element.getBoundingClientRect().right > 1200 - 96),
  );
  if (overflow) throw new Error('og-image: the text runs past the right margin');
  writeFileSync(target, await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: 1200, height: 630 } }));
  process.stdout.write(`og-image: wrote ${target}\n`);
} finally {
  await browser.close();
}
