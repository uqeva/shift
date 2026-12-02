---
title: 'Story 20.10: Production may open self-service signup, and a daily signup report is mailed'
type: 'feature'
created: '2026-12-02'
status: 'in-review'
baseline_commit: 'c39688613fde4b38cfc4b69e0895d1eb4eb1e4f9'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-20-context.md'
---

Status: in-review (built, CI pending). Built on `story/20-10-open-production-signup` (2026-12-02), CI pending, no PR yet. The founder gave FD-12 (the go) on 2026-12-02 and waived H 4 until the first real signups; spec auto-approved on an unattended run from that instruction. Baseline `main` at `c3968861`. Touches no hot file. No migration.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The founder gave the go for production signup (FD-12, 2026-12-02), personal accounts only, as soon as production stands up. The repository still refuses `VITE_SIGNUP_ENABLED` for production (A4), and story 20.9's post-deploy door check fails every production deploy once the door is open. In the first weeks nobody is told how many people signed up unless someone runs `signup-report.sql` by hand.

**Approach:** §9.15's H 6 step 1 as a reviewed change: lift the production refusal in `require-config.mjs` and the deploy action, keeping the `VITE_LEGAL_BASE_URL` and `VITE_CONTACT_EMAIL` requirements; turn the door check into "the door matches the state the `production` environment declares" (`SIGNUP_DOOR`, `shut` by default). Add a host job to `shift-ops.sh` that mails a Croatian count-only summary every day at 08:00 Europe/Zagreb through Resend's HTTP API. Record the founder's go and the H 4 waiver.

## Boundaries & Constraints

**Always:** The repository is public: no address, hostname, real domain, name, email, UUID or secret; placeholders only. Production's bundle is built with the switch forced to `false` unless it is exactly `true`. The report carries counts only, never a signup's address. The Resend key never appears on a command line, in the environment or in a log.

**Ask First:** Anything on a server, Coolify, GitHub settings or variables, or DNS; any change to a founder decision.

**Never:** No deploy, no host change, no migration, no local DB, e2e, supabase or gitleaks run. H 4 is not claimed met: it is waived by the founder, with its date and condition.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Production build, door opened | `VITE_SIGNUP_ENABLED=true`, valid contact and legal base | require-config passes; the bundle renders signup | missing `VITE_LEGAL_BASE_URL` or `VITE_CONTACT_EMAIL` still refused |
| Declared shut | `SIGNUP_DOOR` unset, empty or `shut` | passes only if DB `open` false (one row) and GoTrue `disable_signup` true | any other state fails, naming the switch |
| Declared open | `SIGNUP_DOOR=open` | passes if GoTrue `disable_signup` false and DB `open` true (one row) | DB `open` false passes with a warning (circuit breaker); GoTrue shut, no row, two rows or no answer fail |
| Bad declaration | `SIGNUP_DOOR=Open` (or anything else) | require-config refuses before the deploy; the door check refuses before reading | N/A |
| Report day | counts from production | mail at 08:00: new accounts (confirmed, unconfirmed), personal accounts founded, total, door, ceilings | a non-count from the database fails; nothing sent |
| Zero day | all counts 0 | the mail is sent, subject "0 novih računa" | N/A |
| Resend refuses or is unreachable | HTTP not 200, or curl fails | the unit fails, so `shift-alert@` runs | the key never in the message |
| Key file unsafe | missing, open to others, not `re_…` | fails before sending | N/A |

## Epic AC Deviations

None. Story 20.10 is not in `epics.md`: it is H 6 step 1 of `SECURITY-REVIEW-EPIC-19.md` (DEPLOY.md §9.15), added to epic 20 on the founder's go, with the daily report FD-1 asked for.

</frozen-after-approval>

## Code Map

- `scripts/ci/require-config.mjs` -- `REFUSED_BY_ENVIRONMENT` emptied (production's entry removed, mechanism kept); new `SIGNUP_DOOR_STATES`, `signupDoorProblems` and its annotation in `main`. `REQUIRED_BY_ENVIRONMENT` (contact) and `legalBaseProblems` unchanged.
- `.github/actions/deploy/action.yml` -- build step: production refusal removed, force-off kept for anything but exactly `true`; new input `signup-door`; step renamed *Production's signup door is as declared*, env `SIGNUP_DOOR`.
- `.github/workflows/pipeline.yml` -- `deploy-production`: *Check configuration* env and *Deploy* `with` carry `SIGNUP_DOOR` / `signup-door` from `vars.SIGNUP_DOOR`. Staging untouched.
- `scripts/ci/door-check.sh` -- declared-state check (shut, open; breaker warning).
- `deploy/host/shift-ops.sh` -- `signup-report <env> [--print]`: `report_counts` (read-only, `signup-report.sql`'s definitions), `novih`, `json_string`, `do_signup_report`, `send_report`; keys `SIGNUP_REPORT`, `REPORT_FROM`, `REPORT_TO`, `REPORT_KEY_FILE`; install enables `shift-signup-report@<env>.timer` only when `SIGNUP_REPORT=resend`.
- `deploy/host/systemd/shift-signup-report@.{service,timer}` -- new; `deploy/host/ops.env.example` -- the keys, off.
- `test/coolify-deploy.test.ts`, `test/ci-scripts.test.ts`, `test/host-ops.test.ts` -- pins follow; new cases. `test/host-hardening.test.ts` reads shift-ops's `SOURCES` (unchanged, follows).
- `apps/web/src/vite-env.d.ts`, `apps/web/src/features/auth/services/signup.ts` -- comments only.
- `DEPLOY.md` -- §8.1 step 13, §8.2 `SIGNUP_DOOR` row, §9.9 item 3, §9.15 (go, H 4 waived, steps), new §9.17 (the report's install). §9.16 left alone (another branch is writing it): its `VITE_SIGNUP_ENABLED` row still says production refuses it.
- `SECURITY-REVIEW-EPIC-19.md` -- FD-12 given, H 4 waived, H 6 step 1 built. `ARCHITECTURE-SPINE.md` -- AD-21 amended. `sprint-status.yaml` -- 20-10 entry.

## Tasks & Acceptance

**Execution:**
- [x] `scripts/ci/require-config.mjs` -- lift production's refusal; validate `SIGNUP_DOOR`.
- [x] `.github/actions/deploy/action.yml`, `.github/workflows/pipeline.yml` -- build and door step as above.
- [x] `scripts/ci/door-check.sh` -- declared-state check.
- [x] `deploy/host/shift-ops.sh`, units, `ops.env.example` -- the report.
- [x] Tests in the three files above.
- [x] `DEPLOY.md`, `SECURITY-REVIEW-EPIC-19.md`, `ARCHITECTURE-SPINE.md`, `sprint-status.yaml` -- records.

**Acceptance Criteria:**
- Given the production environment sets `VITE_SIGNUP_ENABLED=true` with a valid contact and legal base, when the deploy job runs, then nothing refuses it and the bundle renders the signup screens.
- Given `SIGNUP_DOOR` is unset, when production deploys with the door shut, then the door check passes exactly as story 20.9's did.
- Given `SIGNUP_REPORT=resend` and a 0600 root key file, when the timer fires at 08:00 Europe/Zagreb, then one plain-text Croatian mail with counts only reaches `REPORT_TO`, a zero day included.

## Spec Change Log

- Review 1 (security pass, one reviewer focused on the door, 2026-12-02): no high or medium finding. Fixed: `SIGNUP_DOOR=open` is refused unless `VITE_SIGNUP_ENABLED` is exactly `true`, so an open door always carries the legal base (L1); Resend's error body is logged printable characters only (L3); a symlinked key file is refused (L4); the ceilings are validated like the counts (N6); "Osnovani osobni računi" counts `founded_by` and `personal` (N7). Left: nothing checks the door between deploys (L2: the report reads only the database switch, not GoTrue or the declared state; recorded in `deferred-work.md`); the breaker warning is a GitHub `::warning` only (N5); one pin reads the source by regex (N8). KEEP: the declared-state check, the fail-closed production build, curl's key on stdin.

## Design Notes

The door check is kept, not retired (§9.15 had said retire): the declared state makes it useful after opening too. Declared open tolerates the database switch at `false` (warning) because §9.15's *Closing* puts `open = false` first and alone during an abuse wave; refusing then would fail every deploy until GoTrue is shut too. Every other mismatch fails, so a half-open door (GoTrue open while declared shut) is still caught.

The report is a `shift-ops` subcommand, not a new script, so it shares the env file's strict reader, the read-only `psql_ro`, the root-only file checks and the `OnFailure` alert. curl reads the key from stdin (`--config -`), the JSON body from a 0600 temporary file.

## Verification

**Commands:**
- `pnpm exec vitest run test/coolify-deploy.test.ts test/ci-scripts.test.ts test/host-ops.test.ts test/host-hardening.test.ts` -- all pass.
- `pnpm exec vitest run test/resource-hygiene.test.ts test/supabase-scaffold.test.ts` -- pass (DB-free root files).
- ShellCheck on `deploy/host/shift-ops.sh` and `scripts/ci/door-check.sh` -- clean.

**Manual checks:**
- Not run anywhere real: the door check's open branch and the report's mail are proved by stubs only. The first production deploy with `SIGNUP_DOOR=open`, and the first 08:00 mail after §9.17's install, are their first real runs.
