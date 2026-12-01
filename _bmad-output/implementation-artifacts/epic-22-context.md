# Epic 22 Context: One person keeps their own shifts, free

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Self-service signup creates only a free personal account: an organization of one whose single member is its own admin. That person sets up their own shift types and turnus, records their own leave, and keeps the calendar, phone feed, reminders and hours. They never see a team, a colleague or a decision to make. Organizations are created only by the operator, and a personal user who wants one is told to get in touch. Production (20.9) follows this epic, and opening production signup remains the founder's go.

## Stories

- Story 22.1: Signing up makes a personal account
- Story 22.2: A personal account sees only its own app
- Story 22.3: *Upiši svoj turnus*: the person sets up their own shifts
- Story 22.4: In a personal account, leave always wins
- Story 22.5: The public page offers *Besplatno za sebe*, and the terms and privacy are linked
- Story 22.6: Production signup is ready to open

## Requirements & Constraints

- A personal account holds exactly one member and no team, whatever a session sends. The database refuses a second member, a team, a loan or a self-service non-personal organization; hiding links is not enough.
- Operator-provisioned organizations see no change. Every story proves their surfaces and figures are unchanged. With no personal account present, every derivation is byte-identical over both fixtures.
- Nothing is pre-filled (no `Dan`/`Noć`, hours, counts or presets), and the `onboarding` and `turnus` copy has no fire-department term, four teams or 12 hours. All copy lives in `hr.json`.
- The repo is public. No address, host, name or secret is committed. The contact email and the legal texts are build inputs.
- A leave over the person's own shift always wins, by derivation. Nothing is stored. The shift leaves band hours, counts as a leave day, is not at work, and no unresolved Conflict is listed or counted.
- Self-service signup asks only for the person's name, the confirmed timezone, the leave year start and leave days. All are required, with 0 days allowed. No organization name, slug or type is asked.
- Emails and reminders to a personal account name no organization, and the feed names no team.
- Erasure of a personal account is on request, by an operator script. Self-service deletion stays deferred. No billing or plan exists.
- The terms and privacy links must exist before production signup opens. `VITE_SIGNUP_ENABLED` is refused for any environment without `VITE_LEGAL_BASE_URL`.
- A story adding a grant, a route guard or an auth path gets a security pass in review.
- Update DESIGN.md, EXPERIENCE.md and the UX-DR lines a story changes in the same change. A change to what a surface shows greps e2e.

## Technical Decisions

- Storage: `organizations.personal boolean not null default false`. No session role has UPDATE on it. Members read it through the organization snapshot. The SPA decides personal mode from this one fact, through one function beside `sessionDestination`, never from a member count, role or missing team.
- `create_organization` is replaced in one migration with the old eight-argument signature removed. It takes the person's name, timezone, leave year start and leave days. It always writes `personal = true`, with a server-generated slug and a constant type pinned to `hr.json` by a root test. Its answers are `ORGANIZATION_CREATED`, `ORGANIZATION_NOT_CREATABLE`, `TRY_LATER` and the input refusals. It keeps the same Kong route, limits, lock, attempt rows, ceiling and caller checks.
- Refusals: BEFORE INSERT triggers on `members` (any row but the Founding Admin's, written under `shift.founding_account`) and `teams` (every row) raise `PERSONAL_ACCOUNT_SINGLE`. They read `organizations` through a `private` SECURITY DEFINER predicate with `search_path = ''`, because no RLS policy may read its own table. `admin-auth` must leave no orphan auth account when the insert fails.
- Operator scripts: `supabase/operator/convert-personal-account.sql` (true to false, by slug, one history entry, never the reverse) and `supabase/operator/delete-personal-account.sql` (one transaction, personal only, count to output). Both are documented in DEPLOY.md section 7.
- Navigation: `destinations.ts` carries the personal set as data, as roles are. One shared route guard sends hidden routes to *Danas*. The guard is navigation; the control is the database and RLS.
- `/moj-turnus` composes the shipped surfaces: shift types, `rotation_patterns`, the schedule source (21.10) with source `PERSONAL` and its offset, and the one-date personal assignment (21.2). The multi-row shift-type form calls the shipped insert once per row in one mutation. There is no second write path.
- Onboarding: `use-onboarding-progress` for a personal account has two facts, a working non-archived shift type and a schedule version. It shows the *Upiši svoj turnus* card until both exist or it is dismissed. Nothing new is stored beyond `onboarding_dismissed`.
- R17: `personal` is an input of the collision, hours and at-work readers and of `member_schedule_inputs` (AD-19). Both runtime-parity fixtures cover a personal member with leave over a shift.
- Contact line: a `mailto:` to the build input `VITE_CONTACT_EMAIL`, which `require-config.mjs` refuses for production when missing or a placeholder.
- Landing: `LANDING_SIGNUP_URL` set shows the register button and the free line. Unset shows neither. New uncommitted build inputs are the Croatian terms and privacy HTML fragments. The image serves `/uvjeti-koristenja` and `/privatnost`. `build:production` refuses a missing or placeholder text. The first view stays under 150 kB.
- Migrations are forward-only, numbered from the next free number at build time (0086 on main at planning).
- Tests: a self-provisioned personal fixture runs the full `rls-isolation` suite in CI (closes D6). The provisioning inventories list every new function, trigger and column. `test/provisioning.test.ts` compares a personal and an operator-provisioned organization. A root test pins that the definer writes `personal = true` and takes no slug.
- Decisions at recommended defaults: staging organizations founded before 22.1 stay organizations. *Povijest promjena* is hidden. Hour bands stay in *Postavke*, not in *Upiši svoj turnus*. Production limits equal staging's (100 accounts and 20 foundings a day, mail 5 an hour per IP, 10 auth mails an hour). The door opens only on the founder's go after the security review section H.

## UX & Interaction Patterns

- `/registracija` says it creates your own free account, for one person, and does not join or create a company's. Beside it: *Za tvrtke i organizacije: javi nam se*. Step 1 of `/postavljanje` becomes *Tvoji podaci*, with every field required and empty.
- Personal navigation is *Danas*, *Kalendar* (*Moj raspored* only: no *Svi timovi*, team filter, swap action or loan mark), *Sati*, *Godišnji* (own leave recorded directly, no request), *Moj turnus* and *Postavke* (timezone, leave year, hour bands, holidays; no organization type, logo or member/team settings).
- Hidden for a personal account: *Za odluku*, *Ručni raspored*, *Ljudi*, *Timovi i raspored*, *Povijest promjena*, `/kalendar/zamjena`, `/godisnji/zatrazi`, `/postavljanje/<korak>`. No surface shows a team, colleague, *bez tima* or request wording.
- Where a team feature would be (and at the foot of the sidebar and the *Više* sheet), one quiet line: *Za tvrtke i organizacije: javi nam se*.
- `/moj-turnus` has three blocks in order, ending *Gotovo → Kalendar*:
  - *Moje smjene*: several rows in one form, nothing selected.
  - *Moj turnus*: *Vrijedi od* empty until chosen, a four-week preview before saving, and sources *vlastiti turnus* or *samo ručno* (never team turnus).
  - *Pojedinačni dani*: change one date to a shift, a day off, or back to the turnus.
- Founding a personal account routes to `/moj-turnus` (until 22.3 ships, to *Danas*). Steps 2–7 are never shown to a personal account.
- Landing: the button reads *Besplatno za sebe*, beside *Za tvrtke: javi se* (to the contact section). The footer links *Uvjeti korištenja* and *Privatnost*. `/registracija` shows the sentence "Registracijom prihvaćaš Uvjete korištenja; kako postupamo s tvojim podacima piše u Izjavi o privatnosti." with both links opening in a new tab. There is no checkbox. The legal pages pass the landing's checks (no script, no third party, `lang="hr"`, axe at both widths and themes).

## Cross-Story Dependencies

- 22.1 to 22.4 build on each other in order: 22.2 needs 22.1's flag, 22.3 needs 22.2's guard and navigation, and 22.4 needs only the flag from 22.1 (independent of 22.2 and 22.3 in files).
- 22.5 needs 22.1's signup copy. It touches `apps/landing` and one `/registracija` line. It may run in parallel with 22.3 or 22.4 only if neither touches `hr.json` at the same time (hot files are sequential). It can be built before the founder's legal texts arrive, but publishing waits for them.
- 22.6 is last. It reviews `SECURITY-REVIEW-EPIC-19.md` against 22.1 to 22.5, adding 5b to 5d in section H and the production opening sequence to DEPLOY.md.
- Depends on epic 19 (signup, 19.1 to 19.5) and on epic 21 pieces: the 21.10 schedule source, the 21.2 personal assignment, the 21.18 holidays and the 21.21 contact and legal-footer deferral.
- Epic 20.9 (production) comes right after this epic.
- Every story is `backlog` in `sprint-status.yaml` until `bmad-create-story` writes its spec.
