---
title: 'Story 22.4: In a personal account, leave always wins'
type: 'feature'
created: '2026-12-01'
status: 'done'
baseline_commit: 'c27102e6e4b66df9457dd671ec6836f7d4d91664'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-22-context.md'
---

Status: done. PR #401, squash `5d5bb391`, CI green on its first and only run (46709736758). Spec auto-approved on an unattended run. Baseline `origin/main` with 22.3 merged (#400, `c27102e6`). Touches no `hr.json`, `index.css` or `components/ui/*`. It does edit `router.test.ts`'s guard inventory, which 22.3 also touched, so it runs after 22.3's merge, never in parallel with another routing story. No migration.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** In a personal account (22.1) a Leave Record over the person's own working shift is a Conflict that only *Za odluku* resolves, and 22.2 hides *Za odluku*. So the shift keeps counting as worked hours, the *Sati* and *Godišnji* figures say a conflict is open, and a turnus changed after the leave raises new conflicts and erasure warnings nobody can act on.

**Approach:** Engine rule R17 in `packages/domain`. `CollisionInput` gains an optional `personal`. When it is true, `collisionsOf` marks each collision `leaveWins: true`, and `unresolvedCollisionsOf` (the one filter behind every list, count and erasure) drops a marked collision. `leaveWinsKeysOf` gives the marked collisions' keys, the derived *Accept as Uncovered*, which the hours' `leaveShifts` take, so the shift leaves the band hours. Nothing is stored. The web's one collision input, `collisionInputOf`, carries the snapshot's `personal`. *Sati*'s leave keys add the derived ones, and *Moj turnus*'s single-day preview lists no conflict that leave wins. Also `/moj-turnus` and its editor send an organization's admin to *Postavke rotacije* (the 22.3 deferral).

## Boundaries & Constraints

**Always:**
- Absent or false `personal` derives byte-identically. Digests pinned on the baseline engine over both fixtures (planned members: assignments and schedule versions) cover the schedules, rosters, hours, explanations, leave cost, collisions, staffing, the unresolved filter with resolutions, and the erasure diff, under `personal` absent and `false`. A personal-only key is never written for an organization.
- Nothing is stored and no write changes. The leave cost and leave days (R4.10) and R12 at-work are unchanged: they already read every Leave Record whatever the resolution.
- A derived acceptance is not a decision. It names no admin, adds no *Prihvaćeno kao nepokriveno* line or uncovered calendar mark, and is not in `acceptedKeys`.
- The parity fixtures gain a full-day Leave Record over two personal-rotation shifts of the pilot's teamless member, outside the ICS golden window and the reminder clocks. Every earlier digest still holds.
- `/moj-turnus` and `/moj-turnus/smjene/$id` register `requirePersonalTurnus`: the admin guard, then an organization goes to `/postavke-rotacije` (or `/postavke-rotacije/tipovi-smjena/$id`), replacing the entry. A personal account is admitted, and so is a mode that cannot be read.

**Ask First:** a migration or a change to `member_schedule_inputs`, a grant or a policy; anything an organization would see beyond the `/moj-turnus` redirect.

**Never:** writing a `conflict_resolutions` row for a personal account; reading the account kind from a member count or a missing team; running DB-connecting tests, e2e or `supabase` locally.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Leave over a shift | personal, full-day record over a working shift | collision with `leaveWins`; unresolved `[]`; hours: the shift is in `leaveMinutes`, not the total, a band or `shiftCount`; leave cost 1 | — |
| Turnus changed after leave | personal, a version adds a shift inside the leave | erasure diff `[]`, new-conflict lines `[]`, the shift reads as leave | — |
| Organization | `personal` absent or `false` | every digest equals the baseline | — |
| Stored resolution | personal, a stored row on a key | the key is still dropped and still leave | — |
| Org admin types `/moj-turnus` | mode `organization` | redirect `/postavke-rotacije`; `$id` → `/postavke-rotacije/tipovi-smjena/$id` | unread mode: admits |

## Epic AC Deviations

- NARROWED: "the server's assembly (`member_schedule_inputs`, AD-19) … they carry `personal`". The assembly does not carry it, and there is no migration. R12.1 already drops every date holding a full-day Leave Record, and R12.2 splits a half day, both whatever the resolution. So R17 changes no at-work shift, and the feed, the reminders and the browser's `.ics` are already right for a personal account. A key no server reader reads would add only an untested column (AD-1: no dead input). The parity fixtures still cover a leave over a teamless member's personal-rotation shifts, and the runtime-parity probe compares that under Node and edge-runtime. AD-29 records this in an as-built note.
- REINTERPRETED: "`personal` is an input of … the hours and at-work readers" (AD-29). Hours read R17 through `leaveShifts`, which the caller derives from `leaveWinsKeysOf`, as it derives a stored acceptance's. At-work needs no input (see above).
- REINTERPRETED (review 1): "reads as resolved by Accept as Uncovered". The effects are those of the resolution: out of the band hours, a leave day, not at work, never listed or counted. But no decision is shown. There is no *Prihvaćeno kao nepokriveno* line, no *zamjena* and no uncovered mark, not even for a stored row left over from before 22.2, because a personal account decides nothing. A half day wins only its absent half (R4.12, R12.2): the worked half stays in the hours, the feed and the reminders.
- REINTERPRETED (review 1): "no unresolved Conflict is listed or counted anywhere". It holds on every surface a personal account reaches. The team surfaces that read only stored decisions (the calendar's override and roster previews, the swaps) are unreachable for it (22.2) and are left unchanged.
- REINTERPRETED: "the runtime-parity fixtures cover a personal member". The fixtures carry no organization flag, since the assembly carries none. The covered member is the pilot's teamless member on a personal rotation, whose every shift is personal, as a personal account's member's are.

</frozen-after-approval>

## Code Map

- `packages/domain/src/collisions.ts` -- `CollisionInput.personal?`, `Collision.leaveWins?`, the mark in `collisionsOf`, the filter in `unresolvedCollisionsOf` (`erasedCollisionsOf` inherits it), NEW `leaveWinsKeysOf`; `src/index.ts` export.
- `packages/domain/test/derivation.ts` -- `Organization.personal?` into the collision input; MOVE `plannedMembersOf` here from `holidays.test.ts` (its digests unchanged). NEW `test/leave-wins.test.ts` -- the R17 cases, the matrix and the `BEFORE_LEAVE_WINS` digests (pinned on `c27102e6`).
- `packages/domain/parity/fixtures.ts` -- `pilot-m4` leave 2027-04-13..14 (`pilot-leave-4`); its R12 case is in `test/leave-wins.test.ts` -- exactly those two shifts leave R12 and nothing else does.
- `apps/web/src/features/conflicts/services/conflicts-queue.ts:368` `collisionInputOf` -- `personal: true` only for a personal snapshot. Every reader inherits it: the queue, the marks (`calendar/services/marks.ts`), `leave/services/leave-conflicts.ts`, the erasures (`conflicts/services/erasures.ts`), `hours/services/hours-conflicts.ts`.
- `apps/web/src/features/hours/services/hours-conflicts.ts` -- `hoursLeaveOf` also returns `leaveWins` (from the same collisions); `hoursConflictsStateOf`'s `leaveKeys` adds them, and `acceptedKeys` is left alone. The figures go through `my-hours.ts`, `organization-hours.ts`, `use-hours.ts` and `use-today.ts` unchanged.
- `apps/web/src/features/planning/services/manual-preview.ts:297` `newConflictsOf` -- through `unresolvedCollisionsOf(…, [])`, so leave wins lists nothing.
- Deliberately left: `hoursLeaveKeysOf` callers (`use-calendar-screen.ts` for the override and roster forms, `swaps/*`): team surfaces a personal account has none of. `today/services/admin-today.ts`: a personal account reads its own *Danas* (22.2). History and *Za odluku*: hidden (22.2).
- `apps/web/src/features/hours/services/hours-explanation.ts` -- a personal account's leave line names no decision (review 1). `calendar/services/marks.ts` -- no uncovered mark for a personal account (review 1).
- `apps/web/src/features/navigation/services/account-mode.ts` -- NEW `ACCOUNT_UNKNOWN` for a mode that cannot be read (review 1), which every guard admits.
- `apps/web/src/features/navigation/services/admin-guard.ts` -- NEW `requirePersonalTurnus`; `pages/moj-turnus.tsx`, `pages/moj-turnus.smjene.$id.tsx` register it; `router.test.ts` (inventory and cases).
- Docs: `engine-rules.md` R17 as built, ARCHITECTURE-SPINE AD-29 `Amended 2026-12-01 (story 22.4) — as built`, `deferred-work.md` (the `/moj-turnus` entry resolved), `sprint-status.yaml` (22.3 done #400; 22.4 review), the 22.3 spec's Status line.

## Tasks & Acceptance

**Execution:**
- [x] Pin the digests on the unchanged engine, then the domain rule, its export and the tests.
- [x] The parity fixture leave and its R12 case.
- [x] Web: `collisionInputOf`, *Sati*'s keys, `newConflictsOf`, with unit tests (a personal snapshot, and an organization's unchanged).
- [x] `requirePersonalTurnus` and its router cases.
- [x] Docs, deferral, status.

**Acceptance Criteria:**
- Given a personal snapshot with a leave over its own working shift, when *Sati*, the calendar marks, the leave preview and the erasure guard derive, then there is no conflict, no erasure and no uncovered mark, and the shift is out of the worked total.
- Given an organization's snapshot, when the web, package and DB-free root suites run, then every existing pin passes unchanged.

## Design Notes

R17 rides on the collision itself, not on a parameter of each filter. Every surface already funnels through `collisionInputOf` and `unresolvedCollisionsOf`, so one input flag reaches every count, list, mark and erasure, with no call site to forget. Hours need the keys, not the filter: `leaveWinsKeysOf(collisionsOf(input))` is the derived acceptance.

## Verification

**Results (2026-12-01, after review 1):** `pnpm typecheck`, `pnpm lint` and `pnpm build` are clean. `@shift/domain` passes 1233 tests (29 files), `@shift/ics` 35 and `@shift/web` 7676 (219 files). One domain run timed out once on 21.9's heavy digest case (`schedule-source.test.ts`, 6.5 s against the 5 s default) while the machine was loaded, and passed on the rerun; that case is unchanged. The DB-free root files pass by name: `resource-hygiene`, `supabase-scaffold`, `runtime-parity` (the probe over the built `dist`, the new parity leave included), `calendar-feed`, `remind`, `feature-boundaries`, `import-cycles`, `localization-applied`, `localization-guard`, `key-hygiene`, `notify-reminder`, `e2e-plural` and `e2e-midnight-guard` (13 files, 4106 tests). Every earlier digest holds unchanged: 21.1's `BEFORE_PERSONAL`, 21.9's `BEFORE_SCHEDULE_SOURCE` and 21.15's `BEFORE_HOLIDAYS`. The parity leave first sat on 2027-04-07..08, inside `at-work.test.ts`'s pinned week, and moved to 2027-04-13..14.

Digest provenance: `BEFORE_LEAVE_WINS` was computed before any source edit, with `packages/domain/src` untouched at `c27102e6`, by a throwaway test that built `leave-wins.test.ts`'s `guardedFiguresOf` with no `personal` key. To reproduce it, check out `c27102e6`, copy `leave-wins.test.ts`'s `guardedFiguresOf` and `plannedMembersOf` into a test there (with `collisionInputOf` as `{ ...shared(organization), leaveRecords: leaveRecordsOf(fixture) }`), and print `digestOf` per fixture.

Coverage of the matrix: rows 1 and 4 are `leave-wins.test.ts` (R17.1) and `hours-conflicts.test.ts` (story 22.4). Row 2 is `leave-wins.test.ts` (R17.2), `manual-preview.test.ts` (the personal new-conflict line) and `leave-conflicts.test.ts`. Row 3 is `leave-wins.test.ts` (R17.3). Row 5 is `router.test.ts` (the 22.4 describe, and the guard inventory).

No migration, DB-connecting test or e2e changed, so CI is the gate only for the parity job under edge-runtime. CI run 46709736758 (PR #401) passed it and every other job on the first run; no fix was pushed for CI. The work was implemented in the orchestrating session, as 22.1 to 22.3 were.

**Commands:**
- `pnpm typecheck && pnpm lint && pnpm build` -- clean.
- `pnpm --filter @shift/domain test`, `pnpm --filter @shift/ics test`, `pnpm --filter @shift/web test` -- green.
- `pnpm exec vitest run test/resource-hygiene.test.ts test/supabase-scaffold.test.ts test/runtime-parity.test.ts test/calendar-feed.test.ts test/remind.test.ts test/feature-boundaries.test.ts test/import-cycles.test.ts test/localization-applied.test.ts test/localization-guard.test.ts test/key-hygiene.test.ts test/notify-reminder.test.ts test/e2e-plural.test.ts test/e2e-midnight-guard.test.ts` -- green (DB-free; `localization-applied` after `pnpm build`).

## Suggested Review Order

**R17 in the domain**

- Entry point: a personal input marks each collision; an organization's gets no key.
  [`collisions.ts:258`](../../packages/domain/src/collisions.ts#L258)

- The one filter drops a marked collision, so every list, count and erasure agrees.
  [`collisions.ts:297`](../../packages/domain/src/collisions.ts#L297)

- The derived Accept as Uncovered, as keys the hours take.
  [`collisions.ts:313`](../../packages/domain/src/collisions.ts#L313)

**The web's one input and its readers**

- The snapshot's one fact enters the collision input.
  [`conflicts-queue.ts:381`](../../apps/web/src/features/conflicts/services/conflicts-queue.ts#L381)

- *Sati*: the derived keys join the leave keys, never the accepted ones.
  [`hours-conflicts.ts:347`](../../apps/web/src/features/hours/services/hours-conflicts.ts#L347)

- A personal account's leave line names no decision.
  [`hours-explanation.ts:385`](../../apps/web/src/features/hours/services/hours-explanation.ts#L385)

- No uncovered mark for a personal account.
  [`marks.ts:130`](../../apps/web/src/features/calendar/services/marks.ts#L130)

- New-conflict lines through the one filter.
  [`manual-preview.ts:300`](../../apps/web/src/features/planning/services/manual-preview.ts#L300)

**Routing: Moj turnus is a personal account's**

- An organization positively read goes to *Postavke rotacije*.
  [`admin-guard.ts:175`](../../apps/web/src/features/navigation/services/admin-guard.ts#L175)

- An unread mode is `unknown`, which every guard admits.
  [`account-mode.ts:55`](../../apps/web/src/features/navigation/services/account-mode.ts#L55)

**Tests**

- The R17.3 digests pinned on the baseline engine, and R17.1/R17.2.
  [`leave-wins.test.ts:71`](../../packages/domain/test/leave-wins.test.ts#L71)

- The parity leave over a personal rotation.
  [`fixtures.ts:345`](../../packages/domain/parity/fixtures.ts#L345)
