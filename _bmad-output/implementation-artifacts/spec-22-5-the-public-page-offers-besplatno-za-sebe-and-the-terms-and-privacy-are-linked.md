---
title: 'Story 22.5: The public page offers Besplatno za sebe, and the terms and privacy are linked'
type: 'feature'
created: '2026-12-01'
status: 'done'
baseline_commit: '5d5bb3918d4272992d2e887fef70fe5e5473c532'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-22-context.md'
---

Status: done. PR #402, squash `4095e32b`, merged 2026-12-01 with `CI passed` green on its first and only run (46720634722, head `f5a3a66c`); no fix was pushed for CI. Spec auto-approved on an unattended run. Baseline `origin/main` with 22.4 merged (#401, `5d5bb391`). Touches `hr.json` (hot), so it runs after 22.4's merge and alone. No migration, no DB test, no e2e change.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Signup now founds a personal account (22.1), but the public page still offers *Registriraj se* with no word on what it gives, and neither the page nor `/registracija` links terms of use or a privacy notice. Production signup may not open without them (O2, H 5b), and the texts name the provider, so they cannot be committed to this public repository.

**Approach:** The landing gains two doors (*Besplatno za sebe*, *Za tvrtke: javi se*) and a free line when `LANDING_SIGNUP_URL` is set. Three new build inputs, never committed: `LANDING_TERMS_FILE` and `LANDING_PRIVACY_FILE` (paths to the founder's Croatian Markdown, rendered at build by a small dependency-free renderer into static `/uvjeti-koristenja` and `/privatnost` pages in the page's layout, headers and checks) and `LANDING_PROVIDER_LINE` (the footer's provider identification). A plain build uses committed, marked placeholders; `build:production` refuses a missing or placeholder one, naming the input. `/registracija` carries UX-DR89's sentence linking both pages under `VITE_LEGAL_BASE_URL`, and `require-config.mjs` refuses `VITE_SIGNUP_ENABLED` in any environment without a valid one.

## Boundaries & Constraints

**Always:** the legal pages have no script, no `style` attribute or element, no inline handler, `lang="hr"`, one `h1` (the text's own), headings in order, the skip link, the six headers and `no-cache`. Every input character is HTML-escaped; Markdown links are `mailto:` or a same-site path only. Fixtures and placeholders are neutral (`example.invalid`, the placeholder mark). The first view stays under 150 kB. Unset `LANDING_SIGNUP_URL` shows neither *Besplatno za sebe* nor the free line; the page then reads as today.

**Ask First:** a new dependency (a Markdown library); a checkbox; requiring `VITE_LEGAL_BASE_URL` for production beyond the signup rule (22.6's H 5d).

**Never:** committing, quoting or copying the founder's texts or the provider's identity anywhere in the repo; touching staging, the live landing or the manual-test stack; running DB tests, e2e or `supabase`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Plain build | no legal inputs | both pages from the placeholders, footer placeholder line, each showing the mark | — |
| Production, real texts | three inputs set, texts without the mark | pages rendered (headings, lists, tables, bold), footer line escaped | — |
| Production, missing/placeholder | any of the three unset, unreadable, empty or carrying the mark | nothing written | `LandingInputError` naming the input |
| Malformed text | no leading `h1`, a second `h1`, a heading jump, a link to `https:`/`javascript:` | nothing written | refused, naming the input and the line |
| Raw HTML in text | `<script>`, `<b onclick>` | rendered as escaped text | — |
| Signup open/closed | `LANDING_SIGNUP_URL` set / unset | doors + free line / today's *Javi se* | — |
| `/registracija` | `VITE_LEGAL_BASE_URL` valid / unset | sentence with two new-tab links / the same sentence as text | — |
| require-config | `VITE_SIGNUP_ENABLED=true`, legal base missing or not a bare `https` origin, or reserved | exit 1, *Refused variable* naming both | any environment |

## Epic AC Deviations

- REINTERPRETED: "Croatian HTML fragments the founder supplies". The founder supplies Markdown; the build renders a safe subset to HTML (the caller's instruction). Sanitizing reduces to escaping everything and emitting only the renderer's own tags.
- REINTERPRETED: "a plain build uses a marked placeholder; `build:production` refuses a missing or placeholder text". The third input, `LANDING_PROVIDER_LINE` (the footer's identification, from the 21.21 deferral), follows the same rule.

</frozen-after-approval>

## Code Map

- `apps/landing/build.ts` -- `readInputs`/`renderPage`/`buildLanding`: add the three inputs, the legal pages, the footer values, the `<!-- nosignup -->` block; NEW `apps/landing/markdown.ts` (renderer + checks, exported for tests).
- `apps/landing/src/index.html`, `404.html`, NEW `src/legal.html`, `src/styles.css` -- doors, free line, footer links and provider line, `.legal` prose and tables (wrap at 320 px).
- NEW `apps/landing/legal/{uvjeti-koristenja,privatnost}.placeholder.md` -- neutral placeholders with the mark.
- `deploy/landing/default.conf` (two exact locations), `Dockerfile` (`test -f`), `scripts/ci/probe-landing-image.sh` (both pages, footer links), `apps/landing/check/page.spec.ts` (legal pages, doors), `.github/workflows/pipeline.yml` landing job (`Besplatno za sebe` grep).
- `test/landing.test.ts` -- pins for all of the above (DB-free).
- `apps/web/src/lib/legal.ts` (+ test), `features/auth/components/signup-form.tsx`, `hr.json` `signup.legal.*`, `vite-env.d.ts`, `.env.example`, `scripts/ci/write-local-env.mjs`.
- `scripts/ci/require-config.mjs` -- `legalBaseProblem`, the signup rule for every environment; `.github/actions/deploy/action.yml` `legal-base-url`; pipeline check steps; `test/ci-scripts.test.ts`, `test/coolify-deploy.test.ts`.
- Docs: DEPLOY §4, §8.2, §9.14; AD-28 `Amended 2026-12-01 (story 22.5) — as built`; DESIGN.md public page; EXPERIENCE.md signup row; `deferred-work.md` (21.21 legal entry, the staging-variables entry); `sprint-status.yaml` (22.4 done #401; 22.5 review); 22.4 spec Status.

## Tasks & Acceptance

**Execution:**
- [x] Landing renderer, inputs, pages, styles, placeholders, image, probe, CI job, Chromium check, `test/landing.test.ts`.
- [x] SPA sentence, `lib/legal.ts` and its test, `hr.json`, env wiring.
- [x] `require-config.mjs`, deploy action and pipeline, their tests.
- [x] Docs, AD-28, deferrals, status.

**Acceptance Criteria:**
- Given the founder's two files and a provider line given at build, when `build:production` runs and the image is probed, then `/uvjeti-koristenja` and `/privatnost` answer 200 with the six headers and the rendered text, and no committed file holds any of that text.
- Given the web, package and DB-free root suites, when they run, then every existing pin passes, updated only where the doors replaced *Registriraj se*.

## Design Notes

Placeholder mark: `Privremeni tekst, nije za objavu` (case-blind), carried by both placeholder files and the default provider line; production refuses any input containing it. The renderer's subset is what the founder's texts use: ATX `#`–`####`, paragraphs, `---` rules, `-`/`*`/`+` and `1.`/`1)` lists (ordered only after a blank line), GFM pipe tables (alignment not drawn), `**strong**`/`__strong__`, `*em*`/`_em_`, `` `code` ``, and `[text](mailto:…)` or a link to `/`, `/uvjeti-koristenja` or `/privatnost`. Production also refuses a `[…]` blank (`[datum]`). A legal page's `<title>` is its `h1` plus ` · Smjenko`.

## Verification

**Results (2026-12-01):** `pnpm typecheck`, `pnpm lint` and `pnpm build` are clean. `@shift/web` passes 7678 tests (220 files). The DB-free root files pass by name: `landing` (100, of which 15 new), `ci-scripts`, `coolify-deploy`, `resource-hygiene`, `supabase-scaffold`, `localization-applied`, `localization-guard`, `key-hygiene`, `static-hosting`, `feature-boundaries`, `import-cycles`. The landing was built plain, imaged and probed offline (`probe-landing-image.sh`, every line `ok`, the two legal pages and the footer links included) and checked in Chromium against the running image (14 cases: the page, both legal pages and the 404, at 320 and 1280 px, both themes, axe clean, no overflow). Then it was built with `build:production` logic from the founder's two Markdown files (read from outside the repository, never copied into it) and signup open, imaged, probed and checked the same way (14 passed); the 320 px screenshots were looked at: the doors and free line on the page, the privacy notice's three tables wrapping inside the width. Both local images were removed and `dist` rebuilt plain. The founder's texts still read *Vrijede od: [datum]*.

**Review 1 (Blind Hunter, Epic AC Auditor; 2026-12-01).** The Epic AC Auditor found all four epic ACs met and no unlisted deviation. The Blind Hunter's findings were triaged; patched: a link's `href` is held from the emphasis pass (an address with `_`); an ordered list starts only after a blank line, so a Croatian ordinal date inside a paragraph stays text; a setext underline is refused; links are limited to `mailto:` and the site's three pages; production refuses a `[…]` blank left to fill (the founder's texts' `[datum]` is now refused, naming the line); the in-repository guard compares realpaths on both sides; a supplied text carrying the mark counts as a placeholder; no underlined space inside the legal links; the placeholder privacy title is *Izjava o privatnosti*; the probe pins `/privatnost/` as 404; the Chromium check is told which build it checks (`LANDING_EXPECT_SIGNUP`); DEPLOY §9.14 states the renderer's subset and the order (landing before `VITE_LEGAL_BASE_URL`). Deferred: an acceptance record of which texts an account accepted (`deferred-work.md`, for the founder with 22.6). Rejected: one i18n key with slots (the sweeps count literal `t()` keys), the hero's *vi* beside *Za tvrtke: javi se* (the epic's copy), SEO tags for the legal pages, stacked tables (the founder's tables are three columns and wrap within 320 px), an OIB check on the provider line, and the existing footer's contact sentence (accurate for the page). After the patches every command above was re-run green, and both the plain and the signup-open images were probed and Chromium-checked again (14 and 14 passed) and removed.

Not run locally (STRICT rules): the app e2e (the new `/registracija` sentence assertions in `e2e/tests/auth/signup.spec.ts` were written unrun; CI run 46720634722 of PR #402 passed them in its e2e job), and no DB test changed.

Coverage of the matrix: rows 1 to 5 are `test/landing.test.ts` (the legal-pages and renderer describes); row 6 is its doors describe and the Chromium check; row 7 is `apps/web/src/lib/legal.test.ts` and the e2e step; row 8 is `test/ci-scripts.test.ts` (the 22.5 case) and `test/coolify-deploy.test.ts`.

**Commands:**
- `pnpm typecheck && pnpm lint && pnpm build` -- clean.
- `pnpm exec vitest run test/landing.test.ts test/ci-scripts.test.ts test/coolify-deploy.test.ts test/resource-hygiene.test.ts test/supabase-scaffold.test.ts test/localization-applied.test.ts test/localization-guard.test.ts test/key-hygiene.test.ts test/static-hosting.test.ts test/feature-boundaries.test.ts test/import-cycles.test.ts` -- green.
- `pnpm --filter @shift/web test` -- green.
- `pnpm --filter @shift/landing build`, `docker build -f deploy/landing/Dockerfile`, `bash scripts/ci/probe-landing-image.sh <image> apps/landing/dist`, then `LANDING_BASE_URL=http://127.0.0.1:<port> pnpm exec playwright test -c apps/landing/playwright.config.ts` -- green, plain and with the founder's texts.

## Suggested Review Order

**The legal texts: inputs and rendering**

- Escape everything first, then recognize only the subset; tags are the renderer's own.
  [`markdown.ts:93`](../../apps/landing/markdown.ts#L93)

- Block parser: one h1, no skipped level, ordinals inside paragraphs stay text.
  [`markdown.ts:152`](../../apps/landing/markdown.ts#L152)

- Links only to `mailto:` and the site's three pages.
  [`markdown.ts:79`](../../apps/landing/markdown.ts#L79)

- The input contract: placeholder, mark, repository, `[datum]` refusals, each naming the input.
  [`build.ts:316`](../../apps/landing/build.ts#L316)

- The footer's provider line: one escaped line, refused in production when missing or the placeholder.
  [`build.ts:290`](../../apps/landing/build.ts#L290)

**The page and the image**

- The two doors and the free line, drawn only with signup open.
  [`index.html:72`](../../apps/landing/src/index.html#L72)

- The nosignup half keeps today's page.
  [`build.ts:471`](../../apps/landing/build.ts#L471)

- Each legal page is one template around its rendered text.
  [`build.ts:574`](../../apps/landing/build.ts#L574)

- Exact locations with the six headers and `no-cache`.
  [`default.conf:87`](../../deploy/landing/default.conf#L87)

**The app's door**

- The sentence under the form, links in a new tab, plain text without a base.
  [`signup-form.tsx:177`](../../apps/web/src/features/auth/components/signup-form.tsx#L177)

- What counts as a legal base: a bare secure origin.
  [`legal.ts:35`](../../apps/web/src/lib/legal.ts#L35)

- Every environment: an open door needs a valid `VITE_LEGAL_BASE_URL`.
  [`require-config.mjs:317`](../../scripts/ci/require-config.mjs#L317)

- The build refuses the same case again.
  [`action.yml:171`](../../.github/actions/deploy/action.yml#L171)

**Checks**

- The image answers both pages and the footer links them.
  [`probe-landing-image.sh:151`](../../scripts/ci/probe-landing-image.sh#L151)

- The legal pages pass the page's Chromium checks at both widths and themes.
  [`page.spec.ts:215`](../../apps/landing/check/page.spec.ts#L215)

- The build contract and the renderer, pinned.
  [`landing.test.ts:282`](../../test/landing.test.ts#L282)
