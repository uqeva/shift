---
title: 'Story 22.7: The app and the public page read personal first'
type: 'feature'
created: '2026-12-02'
status: 'in-review'
baseline_commit: 'bf9f27622f96370809992ab7c5c1e8abedfca1de'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-22-context.md'
---

Status: in review (built, CI pending; no PR yet). Added after epic 22's retrospective, on the founder's direction of 2026-12-02 relayed by the orchestrator, with two design points added mid-build (the landing's header door and the sign-in segmented control). Baseline `origin/main` at `bf9f2762` (20.10 merged). Touches hot files: `hr.json` and `components/ui/radio-group.tsx` (one new export); no other story runs from this baseline. No migration, no DB test.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Production signup opened on 2026-12-02 and founds personal accounts only (AD-29), but the live app reads as if a company is being set up: the sign-in opens on *Organizacija*, and `/potvrda` says the person continues "na postavljanje organizacije". The public page targets DVD-ovi and security firms, not the individuals who can now sign up.

**Approach:** Make `/prijava` personal first with a segmented control (*Osobni račun* | *Član organizacije*), the personal form the default and an organization's link preselecting the member form; fix the personal-facing wording; retarget the landing's title, description, social tags, JSON-LD description and hero at individuals, with *Počni besplatno* as the primary door and DVD-ovi and companies as a secondary section.

## Boundaries & Constraints

**Always:** the repo is public (landing URLs are build inputs). The segment is a radio group (keyboard: one tab stop, arrows move and choose); the choice may be remembered per device, every storage access in `try`/`catch`. With signup off in a build, no control: the member form alone, as before. Every string in `hr.json`. Keep `signup.lede`, `signup.business`, the canonical URL, robots, sitemap, the sharing image and the legal links. Unrun e2e expect what the code renders; every pinned copy in `test/`, `e2e/`, `smoke/` follows its source.

**Ask First:** changing AD-12's address scheme, the signup door or any route.

**Never:** touch a server, run DB tests, e2e, `supabase` or gitleaks locally; regenerate `og-image.png`; add a pricing claim (`offers`) to the JSON-LD.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| New device | bare `/prijava`, signup offered | *Osobni račun* checked, *E-mail* focused, `Nemaš račun? Registriraj se` | N/A |
| Organization link | `/prijava/<slug>` | *Član organizacije* checked, slug row, username focused; no register link | malformed slug still redirects to bare `/prijava` |
| Returning member | device remembers an organization, no stored choice | member form, slug prefilled | N/A |
| Stored choice | `shift.signInMode` = `member`/`personal` | that form opens (a slug overrides it) | unreadable storage reads as none |
| Signup off | `VITE_SIGNUP_ENABLED` not `true` | no control, member form, label *Korisničko ime ili e-mail* | N/A |
| Username on personal form | `ivan.maric` + password | `E-mail ili lozinka nisu točni.`, no request | focus to password |
| Address on member form | `ana@example.com` | organization dimmed, signs in by e-mail alone (UX-DR62) | email refusal |
| Segment changed by keyboard | ArrowRight on *Osobni račun* | *Član organizacije* checked, focus stays on it, choice stored | N/A |

</frozen-after-approval>

## Code Map

- `apps/web/src/features/auth/services/sign-in-mode.ts` -- new: `initialMode`, `readMode`, `rememberMode` (`shift.signInMode`), executed by `sign-in-mode.test.ts`.
- `apps/web/src/features/auth/services/sign-in.ts` -- `signInByEmail`: the personal form's exchange, always the email path.
- `apps/web/src/features/auth/hooks/use-sign-in.ts` -- the mode state, `chooseMode`, `emailField`, `focusOnMount`, `registerOffered` under the personal form only.
- `apps/web/src/features/auth/components/sign-in-form.tsx` -- `ModeControl`, `EmailValue`, `MemberValues`; the forgot panel answers for the form on screen.
- `apps/web/src/components/ui/radio-group.tsx` -- `RadioSegment` (Radix item, 44 px, no dot).
- `apps/web/src/lib/i18n/locales/hr.json` -- the only locale file. New `auth.email`, `auth.usernameOnly`, `auth.mode.{label,personal,member}`; `signup.signIn.register` → `Nemaš račun?`; `signup.confirm.lede` → `… na postavljanje svog rasporeda.`; `signup.forgot.emailHeading` and `usernameHeading` removed.
- `apps/landing/{build.ts,src/index.html,src/styles.css}` -- `PAGE_TITLE`, `PAGE_DESCRIPTION`, the hero, *Počni besplatno* + `text-link` *Prijava*, *Za DVD-ove i tvrtke*.
- Pins: `test/resource-hygiene.test.ts`, `test/localization-applied.test.ts`, `test/landing.test.ts`, `apps/web/src/pages/{prijava.test.ts,screens-sweep.test.ts,key-sources.fixture.ts,source-guards.fixture.ts}`, `apps/web/src/features/auth/sign-in-screen.fixture.ts`, `.github/workflows/pipeline.yml` (the open build's grep), `apps/landing/check/page.spec.ts`, `e2e/pages/login.page.ts`, `e2e/tests/auth/{sign-in,signup}.spec.ts`, `e2e/tests/layout/{numerals,responsive,install}.spec.ts`, `smoke/deployment.spec.ts`.

## Tasks & Acceptance

**Execution:**
- [x] `sign-in-mode.ts` + test -- which form opens, the stored choice -- the order in the module comment.
- [x] `sign-in.ts` + test -- `signInByEmail` -- a username on the personal form never reads as the organization refusal.
- [x] `use-sign-in.ts`, `sign-in-form.tsx`, `radio-group.tsx` -- the segmented control and the two forms.
- [x] `hr.json` -- keys above; no other locale file exists.
- [x] landing -- copy, door, CSS, tests, the CI grep and the Chromium check.
- [x] e2e / smoke -- `LoginPage.chooseMemberForm()` in `fillCredentialsFor`; new cases for the segment and the personal refusal.
- [x] `ARCHITECTURE-SPINE.md` AD-28 `Amended 2026-12-02 (story 22.7)`; `DESIGN.md`, `EXPERIENCE.md`, `DEPLOY.md` §9.14 inputs and the opening sequence; `epics.md` Story 22.7.

**Acceptance Criteria:**
- Given a build with signup on, when `/prijava` opens on a new device, then the radio group *Vrsta računa* shows *Osobni račun* checked and only *E-mail* and *Lozinka*.
- Given `LANDING_SIGNUP_URL` set, when the landing builds, then the header and the hero carry an ink *Počni besplatno* to it and a `text-link` *Prijava*; unset, both are as before.
- Given the landing, then the title is `Besplatni kalendar smjena i turnusa · Smjenko` and the description names `turnus kalendar`, `raspored smjena` and `kalendar smjena` in 145 characters.

## Review

One pass, two reviewers (blind + edge-case; verification-gap + epic AC auditor). Patched: the segment refuses a change while an exchange is in flight; a change clears and re-masks the password; only bare `/prijava`'s segment writes the device's choice, and a successful sign-in remembers the form that signed in; *Natrag na prijavu* lets the first field take focus again; the member form's forgot panel offers the e-mail path again while its entry is an address (signup on); `e2e/tests/layout/install.spec.ts` still waited on the organization field (now the password); the landing's feature line made gender-neutral (`Tvoji sati rada …`) and the dead `.nowrap` rule removed; DESIGN.md and EXPERIENCE.md's earlier landing and sign-in lines marked as superseded. Rejected: a label *Korisničko ime ili e-mail* on the member form beside the segment (the founder's member form is slug + username + password; an address there still works, UX-DR62); behavioural hook tests (AD-15, no jsdom); the landing's claims (offline reads, leave over a shift (22.4) and push reminders all hold for a personal account). Residual: the signup-off screen (no segment) is pinned by `sign-in-mode.test.ts` and the source sweeps only; no run check renders a signup-off build, and the smoke now waits on the password in either layout.

## Design Notes

The member form is unchanged inside (story 7.7, UX-DR62): an address typed there still signs in by e-mail. A device that remembers an organization opens the member form when no choice is stored, so a pilot member who signs out is not sent through an extra tap; the brief's "email is the default" holds for every new device. Changing the segment never moves focus (no `autoFocus` after the first mount), so the arrow keys keep working on the radio group. *Za tvrtke: javi se* moved from the hero into *Za DVD-ove i tvrtke* and is drawn in both landing builds. `applicationCategory` stays `BusinessApplication` and the sharing image's alt text describes the unchanged image.

## Epic AC Deviations

None.

## Verification

**Commands:**
- `pnpm --filter @shift/web typecheck`, root `tsc -p tsconfig.json`, `tsc -p e2e/tsconfig.json`, `tsc -p smoke/tsconfig.json`, `pnpm --filter @shift/landing typecheck` -- clean.
- `pnpm exec vitest run src/features src/pages src/components src/lib` (in `apps/web`) -- 7045 passed.
- `pnpm exec vitest run test/resource-hygiene.test.ts test/supabase-scaffold.test.ts test/landing.test.ts test/localization-applied.test.ts` -- passed (localization-applied against a fresh `pnpm --filter @shift/web build`).
- `pnpm exec eslint` over every touched file -- clean.

**Not run locally (CI is their first run):** the e2e specs (`sign-in`, `signup`, `numerals`, `responsive`, `install`), `smoke/deployment.spec.ts` and the landing's Chromium check (`apps/landing/check/page.spec.ts`, axe at both widths and themes). Their expectations were read from the rendered code: the radio group's name `Vrsta računa`, `role="radio"` items named by their text, `type="email"` and `autocomplete="username"` on the address, `signup.signIn.error` for a username on the personal form, focus on the password after a refusal.
