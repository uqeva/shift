# Sprint Change Proposal: personal accounts (Epic 22), then production

- **Date:** 2026-12-01
- **Author:** Developer (correct-course, headless), for the founder
- **Mode:** batch, unattended. The founder decided the scope on 2026-12-01 and asked for no questions, so each product choice is recorded as a decision with its rationale. The ones the founder may want to change are in §6 (P-1 to P-13), each with a recommended default that stands for planning.
- **Scope classification:** Moderate. One new epic (22, six stories), FR-117 to FR-122 in the PRD (§5.29), engine rule R17 (R6.3 amended), AD-29 in the spine with amendments to AD-21, AD-23, AD-24 and AD-28, two rows in `SECURITY-REVIEW-EPIC-19.md` section H. Nothing shipped changes for an operator-provisioned organization.
- **Status:** scope decided by the founder on 2026-12-01. The planning changes are applied on branch `docs/correct-course-personal-plan`. **Production (20.9) comes right after this epic.**
- **Decision status (2026-12-01):** the founder **accepted P-1 to P-13 at their recommended defaults** (§6), recorded with story 22.1. None is open; each story applies the ones it names.

---

## 1. Issue summary

**Trigger.** Founder decisions of 2026-12-01:

1. **Osobni Smjenko, free.** One person signs up alone, enters their own shifts (a personal rotation and/or manual days, holidays, leave), and tracks them: calendar, *Moj raspored*, the phone calendar feed, reminders, hours. Free forever for one person. The UI is simplified for one person: no teams, members, admin-only screens (*Za odluku*, *Ručni raspored* for others, *Ljudi*, *Timovi i raspored*), swaps or loans. The person is their own admin but sees a personal setup, "Upiši svoj turnus" (a quick set of shift types, then a personal rotation from a date), then their calendar. Reuse epic 19's signup and the existing domain: a personal account is an organization of one with a flag, unless the spine argues for something better.
2. **Organizations are not self-service.** Signup creates only personal accounts. Creating a multi-person organization, or adding members or teams to a personal account, is not possible from the app. Where a personal user would reach for team features: *Za tvrtke i organizacije: javi nam se*, with `info@<domain>` and the landing's contact section. Operator-created organizations (the demo departments, the pilot) keep everything. The landing's register CTA becomes *Besplatno za sebe* plus *Za tvrtke: javi se*.
3. **After this epic, production** (20.9). Production still needs the founder's B2 bucket, alert channel and go.

**Category.** A go-to-market change by the stakeholder. Nothing shipped is wrong: epic 19 built self-service signup for organizations (staging only, door shut in production), and epic 21 built the personal rotation, personal assignments and holidays that a one-person account needs. This change narrows who signup is for and adds a personal face on top of shipped machinery.

**Why it fits the shipped design.** Epic 21 made a member with no team a first-class case: a personal rotation (`member_schedule_versions`, source `PERSONAL`), manual days (`personal_assignments`), teamless conflicts (0081), holidays per organization, and the no-team forms of the feed and reminders. A personal account is that member, alone in an organization.

## 2. Checklist record

| Item | Status | Finding |
|---|---|---|
| 1.1 Triggering story | [x] | None; founder decision after epic 21 and the landing (21.21, 21.28) |
| 1.2 Core problem | [x] | Signup builds a company tenant nobody but a company needs; individuals who work shifts have no way in |
| 1.3 Evidence | [x] | Founder instruction 2026-12-01; epic 19 retro A3/A4 (the door is still shut in production, O2 still open) |
| 2.1–2.2 Current epic | [x] | Epic 20 open (20.5–20.8 `review`, 20.9 `backlog`). Only 20.9's gate changes: after epic 22, no longer after epic 21 |
| 2.3 Future epics | [x] | New Epic 22. No later epic exists |
| 2.4 Obsolete or new epics | [x] | New epic. Epic 19's steps 2–7 remain for operator-provisioned organizations; nothing becomes obsolete or is deleted |
| 2.5 Order | [x] | 22 before 20.9 (founder) |
| 3.1 PRD | [!] → done | §5.29 (FR-117–FR-122) added; §5.24, FR-116, the non-goal "self-serve commerce" line and §7.1 amended |
| 3.2 Architecture | [!] → done | AD-29 added; AD-21, AD-23, AD-24, AD-28 amended; capability map; Deferred (two entries) |
| 3.3 UX | [!] → done | UX-DR86–UX-DR89 in `epics.md`; DESIGN.md and EXPERIENCE.md are updated by each story, as usual |
| 3.4 Other artifacts | [x] | `engine-rules.md` R17 (R6.3 amended); `SECURITY-REVIEW-EPIC-19.md` H 5c, 5d; `sprint-status.yaml`; `deferred-work.md` (two re-owned, two added) |
| 4.1 Direct adjustment | [x] | Viable: a flag, a narrowed definer, refusals, and a personal face over shipped surfaces |
| 4.2 Rollback | [N/A] | Nothing to revert; epic 19 stays as the operator's onboarding path |
| 4.3 MVP review | [x] | Product scope widens to individuals and narrows signup; production waits for it (founder) |
| 4.4 Path | [x] | Direct adjustment through a new epic |
| 5.x Proposal | [x] | This document |
| 6.x Approval and handoff | [x] | Scope decided by the founder 2026-12-01; P-1 to P-13 stand at their defaults for planning |

## 3. Impact analysis and recommended approach

**Approach: direct adjustment, one new epic of six small stories, each shippable alone.**

**The model (AD-29, P-1).** A personal account is an ordinary organization with `organizations.personal = true` and one member, its own admin. The alternatives were weighed and rejected:

- *An account with no organization and a "user calendar"*: a second tenancy model, against AD-10's claim (an org-less account reads nothing, by design), and a second home for the projection, feed and reminders.
- *A `plan` column*: there is no billing, plan or trial (PRD non-goal), and the only other state is "organization", so a boolean says exactly what is true.
- *Inferring personal mode from one member and no team*: an operator-provisioned organization of one would match. One stored fact, written only by `create_organization` (true) and the operator (false), decides it.

**What enforces "not self-service".** Not the UI. `create_organization` (same name, route, limits, lock, ceiling and caller checks, so the door, Kong and the probe are unchanged) takes no organization fields any more and always writes `personal = true`. In a personal organization the database refuses a second `members` row and any `teams` row (`PERSONAL_ACCOUNT_SINGLE`), so no loan, team rotation, swap partner or floater can exist. `admin-auth`'s `createUser` already deletes the auth account it created when the member insert fails (`operations.ts`, "THE COMPENSATION"). The personal UI is a route guard and destination data on top, never the control.

**What the person gets, all shipped:** the calendar in *Moj raspored*, *Danas*, *Sati* and the export, *Godišnji* (recording their own leave directly), holidays and hour bands in their settings, the phone feed (16.x), reminders (17.x), notifications. The personal rotation (21.10) and single-date assignments (21.2) are the turnus and the manual days.

**Leave (R17, P-4).** Today a leave over a shift is a Conflict until an admin resolves it (R6.3), and hours count the shift as worked until it is resolved as *Accept as Uncovered*. In a personal account nobody else can decide, and the decision queue is hidden. So for a personal account every Conflict reads as accepted-uncovered **by derivation**: nothing stored (AD-1, AD-4), robust when the turnus changes after the leave, byte-identical for every other organization. It touches the collision readers and AD-19's assembly, so it is its own story (22.4) with parity fixtures.

**Downstream consumers.**

- **Signup copy** (`/registracija`, step 1): personal wording, the contact line, the terms and privacy links (O2).
- **Navigation and guards:** `destinations.ts` gains the personal audience as data; one guard covers the hidden routes.
- **Emails and reminders:** a personal account's emails name no organization (its "organization" is the person's own name), and the feed names no team.
- **Onboarding:** a personal account never sees steps 2–7; `/moj-turnus` composes the shipped shift type, pattern, schedule-source and one-date surfaces (AD-24's one write path per fact), and the *Danas* card derives from two facts.
- **Landing:** the register button (`LANDING_SIGNUP_URL`, still empty until D-S5) reads *Besplatno za sebe*, beside *Za tvrtke: javi se*; two legal pages served from texts the founder supplies, never committed (they carry the provider's identification).
- **Security review:** D-S5 now reviews 19.1–19.5 **and** 22.1–22.5, and closes D6 with a personal fixture (22.6).

**Data protection.** A personal account holds one person's own data, entered by that person: their email, name, shift types, turnus, leave, holidays, feed token and notification settings. The controller is the provider. What the founder supplies (P-8): the terms of use and the privacy notice in Croatian, naming the provider (legal entity, address, OIB) and the data controller's contact, the processors (the hosting, the email provider), what is stored and why, retention (unconfirmed accounts 7 days, unfounded 30 days, AD-25; an account until it is deleted), and how to ask for erasure (`info@<domain>`). The O2 requirement stands: production signup does not open without the links (H 5b), now enforced by `require-config.mjs` as well. Erasure on request is an operator script (22.6, P-9).

**Effort and risk.** Six stories of epic-21 size. The riskiest are 22.1 (the definer replaced, the refusal triggers, the security pass) and 22.4 (a new domain input under every collision read, guarded by "byte-identical when not personal" and the parity suites). 22.2 touches many surfaces lightly, and its e2e sweep is the main cost. The timeline risk is production waiting for six stories, by the founder's decision.

**Order (build order).** 22.1 (the data and signup) → 22.2 (the personal app) → 22.3 (*Upiši svoj turnus*) → 22.4 (leave wins; needs only 22.1) → 22.5 (landing and legal; needs only 22.1, sequential with 22.2/22.3 in `hr.json`) → 22.6 (the D-S5 review, D6, erasure, the opening runbook). Then **20.9**.

## 4. Detailed change proposals (applied on this branch)

### 4.1 Stories: new Epic 22 in `epics.md`

`epics.md` gains the overview paragraph, CAP-33 (CAP-28 amended by it), Q32, UX-DR86–UX-DR89, the coverage row, the Epic List entry, and the Epic 22 section with its rules for every story:

| # | Story | Gist |
|---|---|---|
| 22.1 | Signing up makes a personal account | `organizations.personal`; `create_organization` founds only personal accounts (name, timezone, leave year, leave days; slug generated); DB refuses a second member and any team; step 1 and `/registracija` copy; operator conversion script |
| 22.2 | A personal account sees only its own app | personal destinations as data, one guard for the hidden routes, *Moj raspored* only, own leave recorded directly, the contact line (`VITE_CONTACT_EMAIL`), emails without an organization |
| 22.3 | *Upiši svoj turnus*: the person sets up their own shifts | `/moj-turnus` over shipped surfaces (several shift types at once, personal rotation from a date with preview, single days), the *Danas* card, founding lands there |
| 22.4 | In a personal account, leave always wins | R17 in `packages/domain`, AD-19 assembly and parity, byte-identical otherwise |
| 22.5 | The public page offers *Besplatno za sebe*, and the terms and privacy are linked | landing CTA and copy, `/uvjeti-koristenja` and `/privatnost` from uncommitted inputs, `/registracija` links (O2), `require-config` refuses signup without them |
| 22.6 | Production signup is ready to open | D-S5 review of 19.x and 22.x with evidence, H 5b–5d, D6 with a personal fixture, erasure script, DEPLOY.md opening sequence and production limits |

Old → new for epic 19's story text: none is rewritten (epic 19 is done). Its behaviour is superseded where AD-23/AD-24's amendments say so; the epic 19 section is left as history.

### 4.2 PRD (`prds/prd-shift-2026-09-01/prd.md`)

- **§5.24**: a "Changed 2026-12-01" note: signup creates only a personal account; FR-96's wizard is for operator-provisioned organizations; FR-94's fields become FR-118's.
- **New §5.29 Personal Accounts**: FR-117 (signup creates only a personal account), FR-118 (one person, refused by the system), FR-119 (the personal app), FR-120 (*Upiši svoj turnus*), FR-121 (leave always wins), FR-122 (terms and privacy before production signup; erasure on request).
- **FR-116**: the register link reads *Besplatno za sebe*, beside *Za tvrtke: javi se*; the footer links the legal pages.
- **§6 non-goal "self-serve commerce"**: personal is a kind of account, not a plan; nothing is sold.
- **§7.1**: a *Personal accounts* scope line before production.

### 4.3 Engine rules (`_bmad-output/specs/spec-shift/engine-rules.md`)

- **R6.3** amended: except in a personal account (R17).
- **New §17 R17.0–R17.3**: personal account defined; every Conflict reads as Accept as Uncovered by derivation; holds whenever the Conflict arises; non-personal organizations byte-identical.

### 4.4 Architecture spine and security checklist

- **AD-29 (new)**, *A personal account is an organization of one, and only signup makes one*: the model, who writes the flag, the database refusals (via a `private` definer predicate, per the epic 21 rule), the SPA's one-fact personal mode, R17's place, texts, data protection, tests.
- **AD-21 amended**: opening production signup opens personal accounts only; H 5c and 5d; `require-config.mjs` refuses `VITE_SIGNUP_ENABLED` without `VITE_LEGAL_BASE_URL`. **Note:** staging's door is open, so staging's build must set `VITE_LEGAL_BASE_URL` and `VITE_CONTACT_EMAIL` before 22.2/22.5 deploy there; this supersedes H 5b's "staging shows none" (`deferred-work.md`, new entry).
- **AD-23 amended**: the five-argument signature, `personal = true` always, the generated slug, `SLUG_UNAVAILABLE` no longer answered to self-service; route, limits, lock, ceiling and checks unchanged.
- **AD-24 amended**: the personal path (`/moj-turnus`, two progress facts, the card's condition on `personal`).
- **AD-28 amended**: the two doors; two uncommitted legal-text inputs served as pages; `VITE_LEGAL_BASE_URL`.
- **Capability map**: CAP-33. **Deferred**: self-service deletion partly answered; a new entry for self-service organizations and invitations into a personal account.
- **`SECURITY-REVIEW-EPIC-19.md` section H**: 5c (self-service founds only personal accounts; D6 with a personal fixture) and 5d (the two SPA inputs and the legal texts set for production).

### 4.5 Tracking

- `sprint-status.yaml`: `epic-22` and its six stories (`backlog`), `epic-22-retrospective: optional`; 20.9's comment now waits on epic 22. Validated with `sprint_plan.py validate`: no new problem (the seven unrecognized-key problems are pre-existing split-story orphans on `main`).
- `deferred-work.md`: D6 re-owned to 22.6; the landing's provider identification and data controller re-owned in part to 22.5; two new entries (staging's SPA inputs; staging's pre-epic self-service organizations, P-2).

## 5. Implementation handoff

- **Scope:** Moderate. Backlog reorganized (a new epic ahead of 20.9); the PRD and the spine are amended on this branch, so no separate architect pass is needed before 22.1. Each story's spec is written by `bmad-create-story` when it starts and built with `bmad-build` under its rules (the persistent facts in `_bmad/custom/bmad-build.toml`).
- **Recipients:** dev (`bmad-build`) for 22.1–22.6; a security pass in the reviews of 22.1, 22.2 and 22.5 (epic 19 retro A8: a grant, a route guard or an auth path); the operator for the staging inputs, the scripts and the 20.9 run; the founder for §6 and §7.
- **Success criteria:**
  - a stranger on staging signs up, confirms, gets a personal account, enters a turnus, and sees calendar, feed, reminders and hours, with no team or colleague anywhere;
  - no request, crafted or not, adds a member or a team to a personal account, or founds a non-personal organization from a session;
  - the demo departments and the pilot see no change, and with no personal account present every derivation is byte-identical;
  - section H is complete except the founder's go; then 20.9 stands production up.
- **After epic 22:** 20.9 (production), then, on the founder's go, H 6 opens production signup for personal accounts and `LANDING_SIGNUP_URL` is set.

## 6. Founder-decidable items (recommended defaults ACCEPTED by the founder, 2026-12-01)

| # | Decision | Recommended default | Alternative |
|---|---|---|---|
| P-1 | How a personal account is stored | An organization of one, `organizations.personal boolean` (AD-29) | A `plan` column (no billing exists); an org-less user calendar (a second tenancy model) |
| P-2 | Organizations founded by signup on staging before 22.1 | Stay organizations; nothing deleted or converted by the migration; the operator acts by hand if told | Convert them to personal by migration |
| P-3 | Screens hidden from a personal account | *Za odluku*, *Ručni raspored*, *Ljudi*, *Timovi i raspored*, **and *Povijest promjena***, swaps, loans, leave requests, steps 2–7 | Keep *Povijest promjena* (harmless, own data) |
| P-4 | A leave over the person's own shift | Always wins, by derivation (R17); nothing to decide, hours and feed right at once | Write the resolution at leave save (misses later turnus changes); or keep *Za odluku* for personal accounts |
| P-5 | The shift-types "quick set" | Several rows entered in one form, all empty; no presets (FR-97, SM-C3) | Offer presets (*Dnevna 7–19* …): needs an FR-97 exception for personal accounts |
| P-6 | What founding a personal account asks | Name, timezone (proposed, confirmed), leave year start, leave days; all required, nothing pre-filled, 0 days allowed | Leave year 1 January and leave days optional (an FR-97 exception) |
| P-7 | Where the contact address lives | One build input `VITE_CONTACT_EMAIL` = `info@<domain>`, a `mailto:`; never committed, refused for production when missing | An organization setting (wrong level: one platform contact) |
| P-8 | The legal texts and consent | The founder supplies Croatian terms and privacy notice (provider identification, controller, processors, retention, erasure contact); the landing serves them from uncommitted inputs; consent by the sentence under the form, no checkbox | A checkbox (legal's call); hosting the texts elsewhere and linking by URL |
| P-9 | Erasure of a personal account | On request to `info@`, the operator's `delete-personal-account.sql`, answered within a month; self-service deletion deferred | Build self-service deletion now (a new destructive path) |
| P-10 | Turning a personal account into an organization | Operator only, `convert-personal-account.sql`, after the person gets in touch; never the reverse | No conversion: the company gets a fresh organization |
| P-11 | Settings a personal account keeps | Timezone, leave year, hour bands and holidays on its *Postavke*; hour bands are not part of *Upiši svoj turnus* (hours show totals without them) | Add hour bands to *Upiši svoj turnus* |
| P-12 | Production limits for personal signup | Staging's values at opening (100 accounts and 20 foundings a day, mail 5 an hour per IP, 10 auth mails an hour for the stack); review after the first weeks with `signup-report.sql`; check the email plan's volume (H 3) | Raise the daily ceilings at opening |
| P-13 | Production and the door | 20.9 stands production up with the door shut and the pilot provisioned; the door opens in the same window only on the founder's go after section H | Open the door later, separately |

## 7. Founder inputs before production

For **20.9** (production stands up):

1. The B2 off-host backup bucket and its application key (H-11; epic 21 retro A2).
2. The alert channel for monitoring (H-13; epic 21 retro A2).
3. Production DNS records (the apex and `www.` for the landing, the app and API hostnames), and the production email sending domain and key.
4. Ratifying H-1 to H-15, still recorded as not ratified (sprint-status, epic 20 comment).
5. Approval to promote the migrations past staging: 0061 to 0085 (epic 14 A2, 16 A3, 17 A1, 18 A3, 19 A1, 21 A1) and epic 22's.
6. Confirming `LANDING_INDEXABLE=1` for production's landing (21.28).
7. The go.

For **opening production signup** (section H, after 22.6 and 20.9):

8. The terms of use and the privacy notice texts (P-8), with the provider's identification (legal entity, address, OIB) and the data controller's contact.
9. The contact address for the app's build input, `info@<domain>` as decided 2026-11-25 (P-7).
10. The D-S5 decisions the review lists (epic 19 retro A3): A10 (one actor can exhaust the ceiling; AAAA), B8 (the measured 840–900 ms sign-in timing residual), C9 and the already-signed-in device, the suspension residuals, a second factor for email identities, epic 17's A3.
11. The separate go for H 6.
