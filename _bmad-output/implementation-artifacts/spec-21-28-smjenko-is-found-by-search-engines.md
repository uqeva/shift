---
title: 'Story 21.28: Smjenko is found by search engines (Smjenko se nalazi na tražilicama)'
type: 'feature'
created: '2026-11-26'
status: 'done'
baseline_commit: '6e2f82495b63c314d5c6901fe2467b997c5d291d'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/spec-21-21-smjenko-the-public-page.md'
---

Status: done. PR #394, squash `de460522`, merged 2026-12-01 with `CI passed` green on run 46633168475 (head `360dcb53`). The first run, 46625840516 (head `b7d78091`), failed only `e2e/tests/calendar/calendar.spec.ts:436` (the picker's current-month case, which on 2026-12-01 crossed into 2027): not this story's code, fixed on `main` by #395 (`129b2329`), and the branch was rebased onto it; no fix was pushed for CI. Set done by the epic 22 retrospective (2026-12-02), which found the status still lagging. Baseline: `origin/main` at `6e2f8249` (#390, 21.27's merge), rebased onto `origin/main` before the push. Touches no hot file. Founder request of 2026-11-26, run unattended.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The public page (21.21) has a builder's title, no canonical, no sharing tags, no structured data, no `robots.txt` or sitemap, and `www.` is not redirected; the app and staging carry nothing that keeps them out of search (deferred-work entry from 21.21's review, "sharing and search basics").

**Approach:** A fourth landing build input `LANDING_CANONICAL_URL` (the apex origin) drives the canonical link, Open Graph and Twitter tags, a JSON-LD data block, `robots.txt`, `sitemap.xml` and an nginx `www.` → apex 301 that `build.ts` generates and the image bakes in. A committed 1200×630 OG PNG is rendered from the brand with Playwright. `apps/web` sends `X-Robots-Tag: noindex, nofollow` and a `meta robots`.

## Boundaries & Constraints

**Always:**
- `LANDING_CANONICAL_URL`: a bare origin (path `/`, no query, fragment or credentials), `https:` (plain `http:` to loopback outside production only), host not starting `www.`. Plain build placeholder `https://example.invalid/`; production refuses missing, reserved, loopback, as for the other inputs.
- Croatian title ≤ 65 characters and description ≤ 160 naming *raspored smjena*, *turnus*, *evidencija smjena*, DVD/*vatrogasci*, *zaštitari*, an app for shifts; `og:type website`, `og:locale hr_HR`, `og:site_name`, `og:title`, `og:description`, `og:url`, `og:image` (+ width, height, alt, type), `twitter:card summary_large_image` and its title, description, image, image alt; all URLs absolute from the input, HTML-escaped.
- One `<script type="application/ld+json">` with an `@graph` of `SoftwareApplication` (name, `applicationCategory` `BusinessApplication`, `operatingSystem` `Web`, description, url, `inLanguage` `hr`, publisher; no `offers`) and `Organization` (name, url, logo). Generated with `JSON.stringify`, `<`, `>`, `&` escaped as `\u003c`/`\u003e`/`\u0026`. No other `<script>`.
- CSP unchanged (`default-src 'none'` covers scripts: a data block is not executed); the Chromium check still sees no console error.
- `robots.txt`: `User-agent: *`, `Allow: /`, `Sitemap: <origin>/sitemap.xml`. `sitemap.xml`: one `<url>` with `<loc><origin>/</loc>` and `<lastmod>` the build's UTC date (`YYYY-MM-DD`).
- `www.` redirect: `if ($host ~* ^www\.) { return 301 <origin>$request_uri; }` in the server block, generated into the build and moved out of the web root by the Dockerfile; every security header on the 301.
- OG image: `apps/landing/src/og-image.png`, 1200×630, the mark (21.24's paths), *Smjenko* in Outfit, a one-line claim; copied byte-identical; served `no-cache` as `image/png`; outside the first view.
- Web: `X-Robots-Tag: noindex, nofollow` in `apps/web/public/_headers` `/*` (so the rendered nginx headers and Cloudflare both send it) and `<meta name="robots" content="noindex, nofollow" />` in `apps/web/index.html`. No `robots.txt` disallow on the app (it would hide the noindex).
- Still: `lang="hr"`, one `h1`, headings in order, descriptive link text, `alt` on every `<img>`, first view < 150 kB, no JS.
- No domain, IP or e-mail committed; `<domain>` placeholders only.

**Ask First:** none expected (unattended; founder-approved 2026-11-26).

**Never:** register Search Console or touch DNS; deploy, push an image, touch staging, the live landing container or the manual-test stack; change the landing CSP; run gitleaks, DB tests, e2e or `supabase`; bare `vitest run`; `pkill`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Plain build | no inputs | canonical, og, sitemap and redirect at `https://example.invalid` | N/A |
| Production | four valid inputs | all absolute URLs on the canonical origin | N/A |
| Missing canonical | `build:production` without it | refused, nothing written | names `LANDING_CANONICAL_URL` |
| Not an origin | `https://x.tld/a`, `?q`, `#f` | refused in every mode | names the input |
| `www.` canonical | `https://www.x.tld` | refused (would loop) | names the input |
| `Host: www.anything` | `GET /a?b=1` | `301`, `Location: <origin>/a?b=1`, six headers | N/A |
| `Host: other` | `GET /robots.txt`, `/sitemap.xml`, `/og-image.png` | `200`, `text/plain` / `text/xml` / `image/png`, `no-cache` | N/A |
| Redirect file | `GET /_server/www-redirect.conf` | `404` (not in the web root) | N/A |

## Epic AC Deviations

None.

</frozen-after-approval>

## Code Map

- `apps/landing/build.ts` -- `readInputs`, `checkUrl` (reuse), `renderPage` values map, `buildLanding` write list; `ICON_FILES` copy pattern.
- `apps/landing/src/index.html` -- head (title, description) and copy; `{{…}}` placeholders, unknown ones throw.
- `apps/landing/check/page.spec.ts` -- the Chromium check (origins, console errors).
- `deploy/landing/Dockerfile`, `default.conf` -- file checks list; server block includes.
- `scripts/ci/probe-landing-image.sh` -- `request()` sends `Host: probe`; `expect()` helper.
- `test/landing.test.ts` -- "no script" and "no origin" checks, title pin, the dist file list, Dockerfile pins.
- `apps/web/public/_headers`, `apps/web/index.html` -- the app's headers and head.
- `test/static-hosting.test.ts:73` `SECURITY_HEADERS`; `test/web-image.test.ts:72` header list and `toHaveLength(6)`; `scripts/ci/probe-web-image.sh:43` named list.
- `DEPLOY.md` §9.14 (line ~3909); `ARCHITECTURE-SPINE.md` AD-28 (line ~930).
- `deferred-work.md` ~line 2340 (21.21's content entry: og/canonical/robots part resolved here).

## Tasks & Acceptance

**Execution:**
- [x] `apps/landing/build.ts` -- `LANDING_CANONICAL_URL` input and checks; head values; JSON-LD; `robots.txt`, `sitemap.xml`, `_server/www-redirect.conf`, `og-image.png`; `now` option for `lastmod`.
- [x] `apps/landing/src/index.html` -- title, description, canonical, og/twitter, JSON-LD placeholder; search-intent words in the copy (*vatrogasci*, *evidencija smjena*).
- [x] `apps/landing/og/og-image.html`, `apps/landing/og/render.ts`, `apps/landing/src/og-image.png`, `package.json` script `og-image` -- render and commit the image.
- [x] `deploy/landing/Dockerfile`, `default.conf` -- require and move the redirect file, include it; require robots, sitemap, OG image.
- [x] `scripts/ci/probe-landing-image.sh` -- host-aware `request`, robots/sitemap/OG routes, www 301s, the redirect file 404.
- [x] `apps/landing/check/page.spec.ts` -- the only script is the JSON-LD block.
- [x] `apps/web/public/_headers`, `apps/web/index.html` -- noindex.
- [x] `test/landing.test.ts`, `test/static-hosting.test.ts`, `test/web-image.test.ts`, `scripts/ci/probe-web-image.sh` -- pins.
- [x] `DEPLOY.md` §9.14 -- four inputs, www redirect (Coolify domains + DNS), Search Console founder steps, app noindex.
- [x] `ARCHITECTURE-SPINE.md` AD-28 -- `Amended 2026-11-26 (21.28)`: fourth input, JSON-LD data block is not a client script, robots/sitemap/OG image, the in-image `www.` redirect, `shift-web` noindex.
- [x] `deferred-work.md`, `sprint-status.yaml` -- mark the resolved part; 21.28 → `review`.

**Acceptance Criteria:**
- Given a plain and a production build, when `test/landing.test.ts` runs, then the I/O matrix's build rows hold and the page's static checks pass.
- Given the built image, when `probe-landing-image.sh` runs offline, then the new routes and the `www.` 301s answer as the matrix says, each with the six headers exactly once.
- Given the web build, when `static-hosting`, `web-image` and the web probe run, then `X-Robots-Tag: noindex, nofollow` is on every answer.
- Given the OG PNG, when it is opened, then it is 1200×630 and shows the mark, *Smjenko* and the claim legibly.

## Spec Change Log

- **2026-12-01, review pass 1 (Blind Hunter, Epic AC Auditor; patch, no loopback).** Findings: a fifth input, `LANDING_INDEXABLE`, was added in implementation without an epic AC or a log entry; a staging (noindex) `robots.txt` still advertised a sitemap; the probe took the canonical origin from the build's own `robots.txt` only; the OG renderer could clip the claim silently; DEPLOY did not name Coolify's www/non-www redirect setting or the HTTP check; AD-28 said the canonical is the only other origin named (the JSON-LD names schema.org, the signup URL may be set); the status lines disagreed; the frozen block's escape text had lost its backslashes. Amended: the epic's 21.28 ACs now name `LANDING_INDEXABLE` (staging stays out of search, the founder's own words of 2026-11-26), so it is no deviation; `robots.txt` names the sitemap only when indexable; the indexable directive adds `max-image-preview:large`; the probe reads the origin from the canonical link, checks robots against the robots meta and takes an optional expected origin; CI's second landing pass is also the indexable build and is probed; `render.ts` fails on text past the margin; DEPLOY and AD-28 corrected; the escape text restored (a typo fix inside the frozen block, not a change of intent). **For the founder to confirm:** `LANDING_INDEXABLE` is fail-safe (unset means `noindex`), so the production build must set `LANDING_INDEXABLE=1`. Rejected: `lastmod` from a commit date (the request says the build date), a 301 `Cache-Control`, `Organization` dropped (requested). KEEP: the generated, in-image `www.` redirect; the unchanged CSP; the committed, byte-identical OG image.

## Design Notes

- The redirect file is generated, not an `ARG`, so the canonical origin has one source (the build input) and the image cannot disagree with the page. It lives in `dist/_server/` only in transit; the Dockerfile moves it to `/etc/nginx/shift/` and removes the directory.
- Traefik must route `www.<domain>` to the container (a second domain on the Coolify resource, plus a DNS record); the image does the 301.
- **Added during implementation, for the founder to confirm: `LANDING_INDEXABLE`** (now in the epic's ACs, see the change log). The intent says staging must never appear in search, but a staging `shift-landing` built as the spec describes would say nothing against indexing. A fifth, optional input closes that: unset (the default), `0` or `false`, the page carries `<meta name="robots" content="noindex, nofollow">`; `1` or `true` (production's build only) makes it `index, follow`; anything else is refused. Fail-safe by design: a forgotten flag hides the production page from search (visible, reversible by a rebuild) rather than exposing staging. `robots.txt` allows everything in both modes (a crawler must fetch the page to read its `noindex`) and names the sitemap only when the page is indexable. The redeploy steps in DEPLOY §9.14 set it for production only.
- The JSON-LD earns no rich result (Google's software-app result needs `offers` and a rating); it is identification only.
- The OG image is committed, not rendered in CI: Chromium's text rasterization differs across hosts, and a byte-identical copy is what the tests can pin. `pnpm --filter @shift/landing og-image` redraws it.
- Implemented directly by the build agent (not a fresh subagent): it had just carried the whole investigation, so a second agent would have repeated it.

## Verification

**Commands:**
- `pnpm exec vitest run test/landing.test.ts test/static-hosting.test.ts test/web-image.test.ts test/coolify-deploy.test.ts test/resource-hygiene.test.ts test/supabase-scaffold.test.ts` -- pass
- `pnpm lint`, `pnpm typecheck` -- pass
- local `docker build` of `deploy/landing` and `deploy/web`, then both probes -- every line `ok`; the Chromium check against a local landing container -- pass
- the OG PNG opened and looked at

**Results (2026-12-01, after review pass 1):**
- the six vitest files: 3379 passed (`test/landing.test.ts` 81), after `pnpm build` so the built-web cases ran too; `pnpm lint` and `pnpm typecheck` pass.
- `probe-landing-image.sh` on a local image of the plain (noindex) build, with the expected origin: 41 `ok`, exit 0 (robots, sitemap, OG image, the `_server` 404s, the `www.` 301s with every header, `wwwprobe` and `probe.www.example` served); with a wrong expected origin it fails at once. On the indexable signup build: exit 0, `robots.txt` names the sitemap. The Chromium check passed 6/6 against both builds (only the JSON-LD script element, no console error, so the unchanged CSP refused nothing).
- `probe-web-image.sh` on a local `shift-web` image built from the new `_headers`: 40 `ok`, no FAIL (`X-Robots-Tag: noindex, nofollow` on every answer); the built `index.html` holds the robots meta.
- The OG image (`apps/landing/src/og-image.png`, 1200x630, about 118 kB) was opened: the mark, *Smjenko* and the claim, nothing clipped; `render.ts` now fails if text passes the right margin, and re-rendering gave the same bytes.
- ShellCheck is not installed locally: CI's `quality` job was its first run on the changed probes, and it passed on both runs of PR #394 (46625840516, 46633168475), as did the landing image job (build, offline probe, Chromium). Every container and image tag this story made was removed.
- Review layers (the coordinator asked for two, to save usage): Blind Hunter and Epic AC Auditor ran; their findings are in the change log. Edge Case Hunter stopped on a usage limit and Verification Gap was not run; the Unrun DB Test Auditor does not apply (no DB test, migration or Edge Function).

## Suggested Review Order

**The build input and what it writes**

- Entry point: the canonical origin is a bare, non-`www.` origin, checked like every URL.
  [`build.ts:209`](../../apps/landing/build.ts#L209)

- Fail-safe indexing: unset means `noindex`; production sets `1`.
  [`build.ts:226`](../../apps/landing/build.ts#L226)

- JSON-LD as data, `<`, `>`, `&` escaped so it can never close its element.
  [`build.ts:279`](../../apps/landing/build.ts#L279)

- robots.txt names the sitemap only for the indexable page.
  [`build.ts:318`](../../apps/landing/build.ts#L318)

- The generated nginx `www.` redirect, from the same input.
  [`build.ts:344`](../../apps/landing/build.ts#L344)

**The page and the image**

- Head: robots, canonical, Open Graph, Twitter, then the data block.
  [`index.html:18`](../../apps/landing/src/index.html#L18)

- The redirect file leaves the web root for the config.
  [`Dockerfile:31`](../../deploy/landing/Dockerfile#L31)

- Included at server level, before any location, under the security headers.
  [`default.conf:55`](../../deploy/landing/default.conf#L55)

**The app is never indexed**

- One header line, rendered into nginx with the others.
  [`_headers:17`](../../apps/web/public/_headers#L17)

- The same in the page.
  [`index.html:26`](../../apps/web/index.html#L26)

**Checks**

- The probe's origin, robots mode and optional expected origin.
  [`probe-landing-image.sh:53`](../../scripts/ci/probe-landing-image.sh#L53)

- The `www.` 301s, path and query kept.
  [`probe-landing-image.sh:167`](../../scripts/ci/probe-landing-image.sh#L167)

- Static tests for tags, JSON-LD, robots, sitemap, redirect, the image.
  [`landing.test.ts:520`](../../test/landing.test.ts#L520)

- In Chromium: the only script element is the data block.
  [`page.spec.ts:146`](../../apps/landing/check/page.spec.ts#L146)

- The OG renderer fails on clipped text.
  [`render.ts:37`](../../apps/landing/og/render.ts#L37)

**Docs**

- The `www.` steps for Coolify and DNS.
  [`DEPLOY.md:4002`](../../DEPLOY.md#L4002)

- Search Console: the founder's steps.
  [`DEPLOY.md:4036`](../../DEPLOY.md#L4036)

- AD-28's amendment.
  [`ARCHITECTURE-SPINE.md:960`](../planning-artifacts/architecture/architecture-shift-2026-09-02/ARCHITECTURE-SPINE.md#L960)
