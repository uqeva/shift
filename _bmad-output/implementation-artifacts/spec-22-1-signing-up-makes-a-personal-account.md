---
title: 'Story 22.1: Signing up makes a personal account'
type: 'feature'
created: '2026-12-01'
status: 'done'
baseline_commit: '7dd88cd96f298af9af87c43db4a5ce21a686a1a7'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-22-context.md'
---

Status: done. PR #398, squash `de6e0626`, merged with `CI passed` green on its first run (run 46653614885, head `639a61e3`); no fix was pushed for CI. Spec auto-approved on an unattended run; kept over 1600 tokens as one cross-layer goal. Baseline `origin/main` at 0085 (`7dd88cd9`); this story takes migration **0086**. Touches `hr.json` (hot file): no other story runs from this baseline in parallel.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Self-service signup founds a company organization (name, slug, type, admin), so anyone can make a multi-person tenant, and a person who only wants to keep their own shifts is asked for a company they do not have.

**Approach:** One migration (0086) adds `organizations.personal`, replaces `create_organization` with a five-argument form that always founds a personal account (an organization of one: the person's name, a generated slug, a constant type), and makes the database refuse a second member and any team in a personal organization. Step 1 and `/registracija` speak to one person; the operator converts a personal account into an organization by script (AD-29, AD-23 as amended; P-1, P-2, P-6, P-10).

## Boundaries & Constraints

**Always:**
- Founder decisions P-1..P-13 stand at their recommended defaults (accepted 2026-12-01; recorded in the proposal's status).
- `create_organization` keeps its name, route, lock, attempt rows, limits, ceiling, GraphQL path guard and step-2 caller checks; only the input, the organization row and the answer change. The old eight-argument signature is dropped in the same migration.
- `personal` has no column grant for any session role; it is written by `create_organization` (true) and the operator (false) only; members read it in the organization snapshot (lenient: a row without it reads `false`).
- The refusals (`PERSONAL_ACCOUNT_SINGLE`, P0001 as message and detail) live in one `private` SECURITY DEFINER trigger function with `search_path = ''`, reading `organizations` through a `private` definer predicate, never its own table. Triggers are named to fire after the stale-admin re-check (no existence oracle for a stranger).
- PLPGSQL: no `old`/`new` alias and no variable named after a column (scaffold guard). Catalog inventories (provisioning grantees + runs-as-owner, scaffold migration pins) are updated together, in each test's own order.
- Copy in `hr.json`; nothing pre-filled; no address, host or name committed. DB-connecting tests are written unrun (STRICT DATABASE RULE); DB scenes as the owner before `actAs`.

**Ask First:** a change to the Kong route or limits; any deletion or conversion of existing organizations by migration.

**Never:** a slug, organization name or type field on step 1; `SLUG_UNAVAILABLE` from self-service; a migration that converts or deletes staging's signup organizations (P-2); a path that turns `false` into `true`; the personal route guard, navigation or `/moj-turnus` (22.2, 22.3); `VITE_CONTACT_EMAIL` (22.2: the contact line is plain text until then).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Founding | verified claimless email identity; name, zone, leave start, days | `{code: ORGANIZATION_CREATED, organizationId}`; org `personal = true`, `name` = trimmed name, type = constant, slug `o-` + 12 `[a-z0-9]`; Founding Admin as today | — |
| Bad input | blank name, day 29, days -1, unknown zone | 22023 `ORGANIZATION_INPUT_INVALID` (detail `admin_name`/`leave_year_start`/`admin_leave_allowance_days`) or `ORGANIZATION_TIMEZONE_UNKNOWN`; nothing counted | page refuses first |
| Second member | any insert into a personal org's `members` (admin, owner, `admin-auth`) | P0001 `PERSONAL_ACCOUNT_SINGLE` | `admin-auth` deletes the account it made, answers 409 `PERSONAL_ACCOUNT_SINGLE` |
| Team | any insert into a personal org's `teams` | P0001 `PERSONAL_ACCOUNT_SINGLE` | — |
| Operator org | same writes, `personal = false` | as before (Q32) | — |
| Conversion | `convert-personal-account.sql` with a personal slug | `personal = false`, one history entry *Osobni račun* | unknown slug / already not personal: refused, nothing changed |

## Epic AC Deviations

- NARROWED: "with *Za tvrtke i organizacije: javi nam se*" — the line is shown on `/registracija` as plain text, without a `mailto:`. Why: the address is the build input `VITE_CONTACT_EMAIL`, which story 22.2 adds with its `require-config` refusal (AD-29, P-7); committing an address is forbidden.
- NARROWED: "a self-provisioned personal fixture is isolated as every other organization (Q29)" — proven by `test/create-organization.test.ts`'s sweep of every public table with an `organization_id`, both ways, against the pilot, now over a personal account. The full `test/rls-isolation.test.ts` over a personal fixture stays D6, owned by 22.6 (`deferred-work.md`, re-owned 2026-12-01); no new entry.
- REINTERPRETED: "`admin-auth` leaves no orphan auth account behind" — proven DB-free against stand-ins (the member insert answering P0001 `PERSONAL_ACCOUNT_SINGLE` makes `createUser` call `deleteUser` and answer 409), as the shipped compensation is proven; the DB half (the refusal itself) is `test/create-organization.test.ts`'s.

</frozen-after-approval>

## Code Map

- `supabase/migrations/0071_create_organization.sql` -- the definer to restate (steps 1–8, white_space class, lock 19003/1, TRY_LATER returned); never edited.
- `supabase/migrations/0086_personal_accounts.sql` -- NEW.
- `supabase/operator/suspend-organization.sql` -- shape for `convert-personal-account.sql` (slug via `shift.organization_slug`, one `do` block).
- `supabase/functions/admin-auth/operations.ts` -- `membersRefusal` (map P0001 + message), `OPERATION_CODES`; the compensation (`deleteUser`) already runs on any insert error.
- `apps/web/src/features/members/services/wire.ts` -- `WIRE_CODES`, `memberWriteFailureOf`, `memberWriteMessageKey` (+ `date-refusal.test.ts`, `write.test.ts` exhaustive lists).
- `apps/web/src/features/auth/{services/create-organization.ts,hooks/use-create-organization.ts,components/create-organization-form.tsx}` + `pages/postavljanje.tsx` -- step 1: drop name/slug/type/proposal; one card *Tvoji podaci*; route to `/danas` when no return target.
- `apps/web/src/pages/registracija.tsx` -- UX-DR86 copy and the plain contact line (`signup-form.tsx` left as is: its member callout still holds).
- `apps/web/src/features/organization/services/snapshot.ts` -- `ORGANIZATION_COLUMNS` + `personal` (lenient), `personal?: never` on every edit shape.
- `packages/domain/src/history.ts`, `apps/web/src/features/history/services/history-rows.ts` -- `personal` as a boolean history field.
- `apps/web/src/lib/i18n/locales/hr.json`; `scripts/auth-email-templates.mjs` -> `supabase/templates/auth-email/*` (confirmation body no longer says "organizacije").
- Root tests: `test/supabase-scaffold.test.ts` (0071 global counts; new 0086 describe; type constant pinned to `hr.json`), `test/provisioning.test.ts` (runs-as-owner, grantees, invoker lists; the twin comparison on five args), `test/create-organization.test.ts` (rewritten for five args + personal cases), `test/housekeeping.test.ts` (one call), `test/resource-hygiene.test.ts` (keys), `test/email-identity-rename.test.ts` or `test/admin-auth-boundary.test.ts` (mapping + compensation).
- `e2e/pages/login.page.ts` (`fillSetup`), `e2e/tests/auth/signup.spec.ts` (founding lands on *Danas*; the taken-slug case goes).
- Left deliberately: `onboarding` card/steps for a personal account (22.3), `destinations.ts` (22.2), `signup-report.sql` (lists by `founded_by`, still right).

## Tasks & Acceptance

**Execution:**
- [x] `supabase/migrations/0086_personal_accounts.sql` -- column; `private.organization_is_personal(uuid)` definer; `private.refuse_write_into_personal_account()` + triggers `members_withheld_from_personal_account`, `teams_withheld_from_personal_account` (BEFORE INSERT, row); drop the 8-arg `create_organization`, create the 5-arg one with revokes/grant -- AD-29, AD-23 amended.
- [x] `supabase/operator/convert-personal-account.sql` + `DEPLOY.md` §7 -- P-10.
- [x] `supabase/functions/admin-auth/operations.ts` + web `wire.ts` + `hr.json` -- the refusal's own code end to end.
- [x] Web step 1, `/registracija`, snapshot, history field, `hr.json`, email templates -- UX-DR86.
- [x] Root tests and e2e listed in the Code Map -- unrun where DB-connecting.
- [x] `ARCHITECTURE-SPINE.md` -- `Amended 2026-12-01 (story 22.1) — as built` on AD-23 and AD-29; `DESIGN.md`/`EXPERIENCE.md` step 1 and signup lines; proposal decision status; `sprint-status.yaml`; deferred-work entries for what review 1 defers (no existing entry is answered by this story; the P-2 entry stays the founder's).

**Acceptance Criteria:**
- Given 0086 applied, when every existing organization is read, then `personal = false` and nothing was deleted or converted (P-2).
- Given the scaffold suite, when it runs, then it pins that `create_organization` has the five parameters, writes `personal = true`, takes and returns no slug, never answers `SLUG_UNAVAILABLE`, and that its type constant equals its `hr.json` key.
- Given `/postavljanje` step 1, when it renders, then it asks only name, the confirmed zone, the leave year start and leave days, all empty, and after `ORGANIZATION_CREATED` lands on *Danas* (or the carried target).

## Design Notes

**Readings of epic ACs (review 1, recorded here because the frozen block is the human's):**
- "no session role holds UPDATE on it": read as AD-29 and `suspended`/`founded_by` read it. `authenticated` holds no UPDATE on `personal` (pinned). `anon` keeps Supabase's table-level default and meets no update policy, and `service_role` is the secret key's trusted role (AD-17). Neither is a session that can write it.
- "the provisioning inventories list every new function, trigger and column": both functions are in `test/provisioning.test.ts`'s runs-as-owner and grantee inventories. Provisioning keeps no trigger or column inventory, so the two triggers are pinned in `test/create-organization.test.ts` (catalog) and `test/supabase-scaffold.test.ts` (source), and the column in both.

**Known gap until 22.3:** a personal account still sees the *Danas* card *Postavljanje: još 5 koraka*, which links to steps 2–7. The teams and people steps there are refused by the database. 22.3 replaces the card for a personal account (AD-24 as amended), and 22.2 guards `/postavljanje/<korak>`. Production's door is shut until then (`deferred-work.md`).

The type constant: `personal_type constant text := 'Osobni račun';`, equal to `hr.json`'s `signup.setup.personalType`, which the history and settings read as the organization's type. The slug is internal (an email identity signs in by address, AD-12): generated under the advisory lock as `'o-' || 12 × substr(alphabet, 1 + get_byte(gen_random_bytes(1),0) % 36, 1)`, checked free, at most twenty tries, else `TRY_LATER` (still four returned limits).

## Verification

**Commands:**
- `pnpm typecheck && pnpm lint && pnpm build` -- expected: clean.
- `pnpm --filter @shift/domain test`, `pnpm --filter web test` -- expected: green.
- `pnpm exec vitest run test/resource-hygiene.test.ts test/supabase-scaffold.test.ts test/email-identity-rename.test.ts test/admin-auth-boundary.test.ts test/auth-email.test.ts test/localization-applied.test.ts` -- expected: green (DB-free).
- DB-connecting (`create-organization`, `provisioning`, `housekeeping`) and e2e (`signup.spec`) -- written unrun; CI's fresh stack ran them green in run 46653614885 (PR #398).

**Results (2026-12-01, before review):** `pnpm typecheck`, `pnpm lint` and `pnpm build` clean. `@shift/domain` 1220 tests and `@shift/web` 7550 tests pass. Fifteen DB-free root files pass by name (`admin-auth-boundary`, `auth-email`, `email-identity-rename`, `localization-applied`, `localization-guard`, `feature-boundaries`, `import-cycles`, `e2e-plural`, `e2e-midnight-guard`, `resource-hygiene`, `supabase-scaffold`, `key-hygiene`, `signup-probe`, `self-hosted-stack`, `runtime-parity`): 3942 passed, 311 skipped. The auth email templates were regenerated with `node scripts/auth-email-templates.mjs`. The I/O matrix's database rows (founding, bad input, second member, team, operator organization, conversion) are covered only by `test/create-organization.test.ts` and `test/provisioning.test.ts`. Those are DB-connecting and were written unrun (STRICT DATABASE RULE); CI's fresh stack ran them first, in run 46653614885 of PR #398, and they passed, as did `signup.spec` in its e2e job. The `admin-auth` row of the matrix ran: `test/admin-auth-boundary.test.ts` covers the 409 and the compensation. Story 22.1 was implemented in the orchestrating session, not by a fresh subagent, to save usage on an unattended run.

**Review 1 (Blind Hunter, Epic AC Auditor, Unrun DB Test Auditor; the three layers the run asked for):** no intent gap or spec defect, so no loopback. Patched:
- The trigger now refuses a stranger in the insert policy's own words (42501) instead of letting the row through, so a definer writing as such a session cannot add a row either.
- An operator-taken slug answers `TRY_LATER`.
- `TEAM_INSERT` as `authenticated` names only the two granted columns, `organization_id` and `name`. Four cases would have failed on the column privilege, and the stranger case passed without exercising the rule. The stranger case now also checks a member insert and an organization control.
- The `personal` INSERT check was replaced: INSERT stays the table-level default, refused by row level security because `organizations` has no insert policy.
- The conversion notice names the admin's address.
- DEPLOY.md §7.7 gained a find-by-address query, what the conversion keeps (type, slug) and the deploy order.
- The spec's own inconsistencies were fixed.

Deferred, with entries: the *Danas* card for a personal account (22.3) and the teams surface's message (22.2). Rejected: modulo bias in the slug, syncing the organization name, the stored type string (AD-23 by design), "besplatni" (founder decision), the `pt-6` card padding (house pattern) and a hook unit test (no DOM runner, AD-15). After the patches, `pnpm typecheck` and `pnpm lint` are clean and the scaffold and boundary files pass (435 tests).

## Suggested Review Order

**The rule in the database**

- The one trigger function: personal check, the founding exit, then stranger and single refusals.
  [`0086_personal_accounts.sql:95`](../../supabase/migrations/0086_personal_accounts.sql#L95)

- A stranger is refused in the policy's words, so the personal flag never leaks.
  [`0086_personal_accounts.sql:114`](../../supabase/migrations/0086_personal_accounts.sql#L114)

- Triggers named to fire after the stale-admin re-check.
  [`0086_personal_accounts.sql:142`](../../supabase/migrations/0086_personal_accounts.sql#L142)

**The five-argument definer**

- Same steps as 0071; only input, organization row and answer change.
  [`0086_personal_accounts.sql:156`](../../supabase/migrations/0086_personal_accounts.sql#L156)

- `personal = true`, the person's name, the pinned type and the generated slug.
  [`0086_personal_accounts.sql:311`](../../supabase/migrations/0086_personal_accounts.sql#L311)

- An operator-taken slug is a neutral limit, not a raw error.
  [`0086_personal_accounts.sql:341`](../../supabase/migrations/0086_personal_accounts.sql#L341)

**Operator and edge function**

- One-way conversion by slug, refusing unknown and non-personal organizations.
  [`convert-personal-account.sql:55`](../../supabase/operator/convert-personal-account.sql#L55)

- When and how to convert, and the deploy order.
  [`DEPLOY.md:1670`](../../DEPLOY.md#L1670)

- `admin-auth` maps the refusal after its compensation deletes the new account.
  [`operations.ts:504`](../../supabase/functions/admin-auth/operations.ts#L504)

**The SPA**

- Five request fields; no slug, organization name or type.
  [`create-organization.ts:191`](../../apps/web/src/features/auth/services/create-organization.ts#L191)

- Founding lands on *Danas* or the carried target.
  [`use-create-organization.ts:101`](../../apps/web/src/features/auth/hooks/use-create-organization.ts#L101)

- The one fact 22.2 reads, lenient for fixtures.
  [`snapshot.ts:940`](../../apps/web/src/features/organization/services/snapshot.ts#L940)

- UX-DR86's contact line, plain until 22.2.
  [`registracija.tsx:37`](../../apps/web/src/pages/registracija.tsx#L37)

**Tests**

- The refusals, conversion, Q32 and the stranger cases (DB, written unrun).
  [`create-organization.test.ts:657`](../../test/create-organization.test.ts#L657)

- Source pins for the migration, including the type constant tied to `hr.json`.
  [`supabase-scaffold.test.ts:8180`](../../test/supabase-scaffold.test.ts#L8180)
