---
title: 'Story 22.6: Production signup is ready to open'
type: 'feature'
created: '2026-12-01'
status: 'done'
baseline_commit: '4095e32b77c8eaaad3a9e59b601cbb7a267de044'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-22-context.md'
---

Status: done. PR #403, squash `eec89903`, CI green on run 46736135812 (2026-12-01); the first run, 46732645627, failed `test/personal-isolation.test.ts` alone (below, *CI fix*), fixed by `3e316b81`. Set done by story 20.9's change (2026-12-02), which also records the founder's decisions FD-1 to FD-11 at the recommended defaults (FD-12, the go, not given). Spec auto-approved on an unattended run. Baseline `origin/main` with 22.5 merged (#402, `4095e32b`). Touches no hot file (`hr.json`, `index.css`, `components/ui/*`, `chrome.tsx`). No migration (0088 stays free). Founder decisions are listed, never taken.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Production signup may open only after the D-S5 security review (`SECURITY-REVIEW-EPIC-19.md`, sections A–H) has run over 19.1–19.5 and 22.1–22.5 with evidence, D6 is closed, an erasure path exists (P-9), and the operator has one written opening sequence with production's limits (P-12, P-13). None of these exists yet: the checklist is still "not a review result".

**Approach:** Run the review as a document update: every row of A–G gets a verdict (pass, deferred with its owner, or founder decision) and its evidence; section H gains checkable 5c and 5d. Close D6 with a self-provisioned personal fixture that runs the suite's isolation properties, enumerated from the catalog, in both directions against both seeded fixtures (DB tests, CI-run). Add `supabase/operator/delete-personal-account.sql` with a DB test, document erasure (§7.8) and the production opening sequence, limits and open founder inputs in DEPLOY.md. Settle the four deferrals 22.6 owns.

## Boundaries & Constraints

**Always:** the repo is public (no host, address, key or name). DB tests are written unrun and built as the owner before `actAs`; expected codes are read from the script's own `raise`. Operator scripts are one `do` block reading the slug from `shift.organization_slug`. Every founder decision is listed with a recommended default and left open.

**Ask First:** any change to the door's switches, limits or `require-config.mjs`'s production refusal of `VITE_SIGNUP_ENABLED` (that is H 6's reviewed PR, after the founder's go).

**Never:** open any door; change a migration; run a DB test, e2e, `supabase` or docker locally; decide A10, B8, C9, the suspension residuals, a second factor, epic 17's A3 or the text-acceptance record.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Erase | slug of a personal account with rows | its organization's rows in every table with `organization_id`, its history, its attempts and its one auth account (identities cascade) are gone in one transaction; other organizations unchanged; a notice gives the counts | N/A |
| Not personal | an operator-provisioned slug | nothing changes | `ORGANIZATION_NOT_PERSONAL` (22023) |
| Unknown / missing | unknown or blank slug | nothing changes | `ORGANIZATION_UNKNOWN` (P0002) / `ORGANIZATION_SLUG_MISSING` (22023) |
| Files | a logo object under the organization's prefix | nothing changes; the operator removes it through Storage first | `ORGANIZATION_HAS_FILES` (55000) |
| Not single | a personal account holding a second member | nothing changes | `PERSONAL_ACCOUNT_NOT_SINGLE` (55000) |
| D6, outward | the personal admin's session | reads no row naming a pilot or UJ-5 id in any public relation; every insert, update and delete into theirs changes nothing; every function answers their real ids as absent ones | N/A |
| D6, inward | pilot and UJ-5 admin and member sessions | the same, toward the personal account's ids | N/A |
| Personal link | a personal account's email or push | links to bare `/prijava?povratak=…`; an organization's keep `/prijava/<slug>` | N/A |

## Epic AC Deviations

- REINTERPRETED: "a self-provisioned personal fixture runs the full suite (Q29, NFR-30)". Most of `rls-isolation`'s cases need a member-role colleague, a bystander or a team, which a personal account refuses by design (Q32). The personal fixture instead runs the suite's isolation properties enumerated from the catalog (every public relation read, insert, update and delete, every executable function, Storage), both directions, against both seeded fixtures, with a non-vacuity floor. Why: the literal reading is impossible for an organization of one, and the catalog sweep covers every table and function the suite does, including ones added later.
- NARROWED: "every row of A to G is reviewed … nothing is open at high severity, and section H gains: 5b checked, 5c, 5d". Every row has a verdict, but the rows that need production or a dev fix (A8, A9, B2, B9, G1) are DEFERRED to 20.9 and the operator before H 6, the four founder rows (A10, B8, C9, G2) are listed as decisions, and H 1 and 5c are checked only once the cases written unrun (D6, P6, P7) pass on CI; 5d is checked on production after 20.9. Why: production does not exist yet (P-13), and the rules forbid running DB tests locally. (Amended in review 1: the first wording named rows the review then graded otherwise.)

</frozen-after-approval>

## Code Map

- `_bmad-output/planning-artifacts/architecture/architecture-shift-2026-09-02/SECURITY-REVIEW-EPIC-19.md` -- the checklist; gains a "D-S5 review (story 22.6)" section: per-row verdicts and evidence, the epic 22 rows, H 5b–5d checkable, the founder list.
- `test/catalog-sweep.ts` -- reuse `publicRelations`, `executableFunctions`, `argumentsFor`, `unsweepable`, `snapshot`, `attempt`; `call` releases on success, so the live sweep needs an undoing call.
- `test/create-organization.test.ts:80-140` -- `account`, `door`, `actAs`, `create` recipes; `:491` the narrowed 19.3 sweep this supersedes.
- `test/schedule-inputs-parity.test.ts:225-360`, `test/calendar-feed-tokens.test.ts:229` -- owner insert recipes (leave, pattern, steps, schedule version, holiday, feed token).
- `test/notify-boundary.test.ts:1412-1530` -- `serviceRoleClient`, `arrange`: the real claim, for the personal claim-row case.
- `supabase/operator/convert-personal-account.sql` -- the script shape to follow; `test/supabase-scaffold.test.ts:8336` its pin.
- `supabase/functions/notify/messages.ts:611-628, 820-840, 890-910` -- `linkOf`, `signInPathOf`; `apps/web/src/pages/prijava.tsx:232` bare `/prijava` follows `povratak`.
- `e2e/tests/auth/signup.spec.ts:216` -- the personal app case; `e2e/pages/base.page.ts:105-112` the phone bar and *Više* sheet.
- `DEPLOY.md` §7.7, §9.9, §9.10 -- conversion, switches, Kong limits (staging values), report.
- `_bmad-output/implementation-artifacts/deferred-work.md:1883,1962,1986,2064,2088,2097,2202-2214,2593,2602,2623` -- the entries this review answers or lists.

## Tasks & Acceptance

**Execution:**
- [x] `test/personal-account.ts` -- new DB helper: found a personal account as `create_organization` does (owner scene, then the founder's session), and populate it with one row in each table a personal account fills.
- [x] `test/personal-isolation.test.ts` -- new DB file: D6 both ways over both fixtures; the erasure script's matrix.
- [x] `supabase/operator/delete-personal-account.sql` -- new erasure script.
- [x] `test/supabase-scaffold.test.ts` -- pin the erasure script's shape (one `do` block, the slug setting, the refusals, deletes only the organization, its history, its attempts and its account).
- [x] `test/notify-boundary.test.ts` -- a real-claim case: a personal account's row is claimed `personal = true`, and the sent email names no organization.
- [x] `supabase/functions/notify/messages.ts`, `test/notify-reminder.test.ts` -- a personal account's links use bare `/prijava`; pinned DB-free.
- [x] `e2e/tests/auth/signup.spec.ts` -- the personal phone bar, the *Više* sheet and its contact line.
- [x] `DEPLOY.md` -- §7.8 erasure on request; §9.15 the production opening sequence, the production limits (P-12) and the founder's open inputs.
- [x] `SECURITY-REVIEW-EPIC-19.md`, `deferred-work.md`, `sprint-status.yaml`, spec 22.5 -- the review result; mark resolved deferrals; 22.5 done, 22.6 review.

**Acceptance Criteria:**
- Given the checklist, when read, then each A–G row has a verdict and evidence, H 5b–5d say what checks them, and the founder decisions are listed with defaults (in the checklist and in DEPLOY.md §9.15).
- Given CI's fresh stack, when `test/personal-isolation.test.ts` runs, then both sweeps find no offence with their non-vacuity floors met, and the erasure matrix holds.
- Given a personal account's email or push, when rendered, then its links are bare `/prijava?povratak=…` and an organization's are unchanged.
- Given the DB-free root files, when run by name, then they pass.

## Spec Change Log

- Review 1 (Epic AC Auditor): the NARROWED deviation named rows (A2, B1–B5, G2) the review graded otherwise and left out the pending-CI boxes; its wording now states the review's actual verdicts. The I/O matrix gained the `PERSONAL_ACCOUNT_NOT_SINGLE` row the script already had, and the ACs gained the erasure, D6 and link outcomes (Blind Hunter). No code was re-derived. KEEP: the D6 reinterpretation, and every founder decision left open.

## Design Notes

- **Founder decisions are listed, not taken** (FD-1 to FD-12 in the checklist's *D-S5 review* and DEPLOY.md §9.15), each with a recommended default. The FD prefix keeps them apart from checklist rows F1–F4.
- **The `o-…` slug in links** (22.2's question) is answered by code: a personal account's links are bare `/prijava?povratak=…`, which a signed-in visitor follows as the slug route does (`prijava.tsx`, `prijavaBareRoute`), and which never prefills the organization field with a slug the product shows nowhere.
- **Erasure is checked by request, then confirmed** by a mail to the account's sign-in address (DEPLOY.md §7.8): a forged *From* never erases an account.
- Implemented in the orchestrating session, not a fresh subagent, to save usage on an unattended run (as 22.1 was).

## Verification

**Commands:**
- `pnpm typecheck && pnpm lint && pnpm build` -- clean.
- `pnpm exec vitest run test/resource-hygiene.test.ts test/supabase-scaffold.test.ts test/notify-reminder.test.ts` and the other DB-free root files by name -- green.
- DB files (`test/personal-isolation.test.ts`, the new case in `test/notify-boundary.test.ts`) and the e2e case -- written unrun; CI ran them: green on run 46736135812 (PR #403), after one fix to the sweep's own arguments.

**Results (2026-12-01, after review 1):** `pnpm typecheck`, `pnpm lint` and `pnpm build` clean. Eighteen DB-free root files pass by name (`resource-hygiene`, `supabase-scaffold` with the new erasure pin, `notify-reminder` with the bare-link cases, `email-layout`, `ci-scripts`, `coolify-deploy`, `self-hosted-stack`, `key-hygiene`, `feature-boundaries`, `import-cycles`, `landing`, `host-ops`, `host-hardening`, `static-hosting`, `localization-guard`, `localization-applied` after `pnpm build`, `e2e-plural`, `e2e-midnight-guard`): 4508 passed. No web, domain or ics source changed, so their unit suites were not re-run. NOT RUN locally (STRICT DATABASE RULE, the caller's rules): `test/personal-isolation.test.ts` (D6 both ways over both fixtures, five erasure cases), `test/notify-boundary.test.ts`'s personal claim case, and the phone case in `e2e/tests/auth/signup.spec.ts`; CI's fresh stack was their first run: run 46732645627 failed the personal-isolation sweep (below), run 46736135812 passed all of them (`test/personal-isolation.test.ts`, the notify-boundary claim case, the phone case in the e2e shards), so the checklist's D6, P6 and P7 now read PASS (story 20.9's change); H 1 and H 5c have their condition met and are left to the founder's H review. Gitleaks is the orchestrator's before the push.

**CI fix (PR #403, first run).** Only `test/personal-isolation.test.ts` failed: all four sweep cases reported `replace_conflict_member(uuid, date, uuid, uuid, text, uuid): refused 23514 ≠ refused 23503`. Not a leak. The sweep fed `p_member_id` and `p_replacement_id` the same real member (the first row of one table), so the real call met 0038's `CONFLICT_REPLACEMENT_IS_ABSENT_MEMBER` (23514). The absent call's two different random ids reached the composite key instead (23503). The absent arguments now keep the real arguments' equalities, so the two calls differ only in whether the ids exist. Each function still has to answer the same code both ways, and the no-row-written checks are unchanged.

Matrix coverage: Erase, Not personal, Unknown/missing, Files and Not single are `test/personal-isolation.test.ts`'s erasure cases; D6 outward and inward its two sweeps; Personal link is `test/notify-reminder.test.ts` (ran, green) and the real-claim case (green on CI, run 46736135812).

**Review 1 (Blind Hunter, Epic AC Auditor, Unrun DB Test Auditor; the three layers the run asked for).** No intent gap; one spec wording defect (logged above). Patched:
- The write sweep now reads a refusal as `refusedWrite` does (42501 or no row), so a NOT NULL or CHECK refusal can no longer hide a missing insert policy; each undone call releases its savepoint.
- A `PERSONAL_ACCOUNT_NOT_SINGLE` DB case; the erasure notice no longer reads as if history were counted twice.
- B2 regraded DEFERRED (its production re-run); B5's banned-account timing direction corrected (slower, not faster); FD-2 states the guess budget (1440 an hour per address); FD labels replace F-n; the outcome counts P6 and P7.
- DEPLOY.md §7.8: the account is found by its sign-in address, the request is confirmed by a mail to that address, each refusal has its next step, a post-run check, and the residuals (open tokens, a claimed message, GoTrue's id-keyed rows). §9.15: every box of H before the go, the deferred items, the H 3 comparison with the stack-wide budget, the closing order explained, and the founder list with defaults.
- The phone case asserts exactly four tabs and an exact contact-line match.
- `deferred-work.md`: A9/B2's production checks and the untested `ERASURE_INCOMPLETE` path, as new entries.

Rejected: changing the fixture's queued code (the auditor confirmed `LEAVE_REQUEST_APPROVED` is valid for the claim, and the case tests the claim and the render, not a flow); a test of the signed-out bare `/prijava` path (shipped behaviour of story 7.7, covered by the router's tests); filling push and notification-settings rows (the leftover check covers every table with an `organization_id`, and the runbook no longer names them); moving 22.5's done bookkeeping out (the done-rule puts it in the next change); line-numbered Code Map anchors (the house style).
