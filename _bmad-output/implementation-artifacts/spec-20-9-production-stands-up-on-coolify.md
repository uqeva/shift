---
title: 'Story 20.9: Production stands up, and DEPLOY.md is the self-hosting runbook'
type: 'feature'
created: '2026-12-02'
status: 'in-progress'
baseline_commit: 'a2df201de55acb6eac32eed6ae60648e43a83a79'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-20-context.md'
---

Status: in-progress. The developer's preparation is built on `story/20-9-dev-prep` (2026-12-02; CI pending, no PR yet): FD-10's dev items and production's configuration with placeholders. Everything else is the operator's checklist below, and most of it waits on the founder's inputs. Spec auto-approved on an unattended run. Baseline `main` at `a2df201d` (epic 22 merged). Touches no hot file. No migration (0088 stays free).

**Operator run, 2026-12-02** (the founder's go, signup shut): checklist steps 1-7, 9 (the door check by hand; `DEPLOY_ENABLED` not yet), 10, 11, 12 and 13 as the interim (local backups, the local drill; B2 and ntfy deferred by the founder), 15 done; step 8 skipped (no pilot organization). Step 11's A8 FAILS on both stacks (a dev item), and two smoke cases fail on both stacks. The log is DEPLOY.md §9.16 *Stood up 2026-12-02*; the open items are in `deferred-work.md` (the 20.9 entries of that day).

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Production must stand up on Coolify with the signup door shut (P-13), and the D-S5 review (`SECURITY-REVIEW-EPIC-19.md`) left four dev items to 20.9 (FD-10): GoTrue's audit log sees no client address (A8), Kong drops its own relay failure lines (B9), nothing checks production's door after a deploy, and the mail relay has no concurrency bound (A10). The founder decided FD-1 to FD-11 at the recommended defaults on 2026-12-02; FD-12 (the go) is not given.

**Approach:** Build the four FD-10 items in the compose and the deploy action, with tests; record the founder's decisions; prepare production's configuration in the repository with placeholders only; and write the remaining operator steps as one ordered checklist, each naming the input it waits on.

## Boundaries & Constraints

**Always:** The repository is public: no address, hostname, real domain, name, email, UUID or secret; `<domain>` placeholders only. Kong's anti-enumeration answer (`200 {}`) never changes. Every Lua change runs in the fengari stand-in, and only a running Kong proves it on the pinned image.

**Ask First:** Anything that touches a server, Coolify, DNS, the firewall or a credential; any change to a founder decision; opening the door (FD-12).

**Never:** No deploy, no host change, no new migration, no paid service, no local DB or e2e run.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Audit address | any request on an auth route | GoTrue receives `X-Forwarded-For: <client>`, the client's own header replaced | a refused spelling stops before it (404) |
| Relay refused | GoTrue answers 4xx/5xx or nothing | `AUTH_MAIL_RELAY <route> <status>` at `crit` | the client still gets `200 {}` |
| Relay burst | an email relay while 8 wait on GoTrue | not relayed; `AUTH_MAIL_RELAY <route> BUSY` at `crit` | same answer; slots free as GoTrue answers, or fails |
| Door shut | production deploy, `open = false`, GoTrue `disable_signup: true` | the job passes | N/A |
| Door open | `open` true, no row, two rows, unreadable; or GoTrue `false`, or no answer | the job fails, naming the switch | an alarm after the release is live: close the door (§9.15) |

## Epic AC Deviations

- PENDING (not deferred; this story stays `in-progress`): "the Coolify project `shift-production` … stood up as in 20.5 … secrets fresh … first `db push` outside the pilot's working hours … pilot organization provisioned", and "the DEPLOY §6 checks and `smoke-production` pass, backups and monitoring are verified on it, and an outside scan shows only 80 and 443". This change prepares them; the operator checklist below meets them, once the founder's inputs exist. Why: no production DNS, Resend key, B2 credential, alert channel or go exists yet, and the rules forbid touching the host.
- PENDING: "DEPLOY.md … contains no instruction for Supabase cloud or Cloudflare, and `DEPLOY_ENABLED` is `true`". Not in this change: the hosted runbook (§0–§5) is rewritten in a later 20.9 change, once production's path is proved (DW, the 20.5 runbook entry and the 20.6 hosted-leftovers entry); `DEPLOY_ENABLED` is checklist step 9.

</frozen-after-approval>

## Code Map

- `deploy/coolify/supabase/docker-compose.yml` -- Kong's `kong.yml`: a second pre-function chunk on each of the eight `auth-v1-*` services sets `X-Forwarded-For` (A8); the `auth-v1-mail` post-function now returns its per-request function (closure form, Kong 2.8 keeps it), holds `in_flight` against `RELAY_BOUND = 8`, logs through `relay_log` at `ngx.CRIT` (B9), and sends `X-Forwarded-For` beside `X-Real-IP`.
- `scripts/ci/door-check.sh` -- new: the post-deploy door assertion (psql over the tailnet; GoTrue's `/settings` through `net.http_get`).
- `.github/actions/deploy/action.yml` -- step *Production's signup door is shut*, production only, after *Deploy shift-web*.
- `.github/workflows/pipeline.yml` -- ShellCheck covers the new script.
- `test/self-hosted-stack.test.ts` -- the stand-in keeps a returned function across runs (as one Kong worker), records levels and set headers, can hold timers; three new cases (bound, crit, `X-Forwarded-For`), the relay case extended.
- `test/coolify-deploy.test.ts` -- the psql stand-in answers the door queries; four door-check cases; the step order.
- `deploy/coolify/supabase/production.env.example` -- the API's Coolify domain and DNS (A only) named; already carries P-12's limits and the shut door.
- `DEPLOY.md` -- §8.1 step 13 (the door check), §9.9 (audit address, crit, the bound), §9.15 (FD decided, FD-10 built, H 6's PR retires the check), new §9.16 (production's configuration and inputs).
- `SECURITY-REVIEW-EPIC-19.md` -- FD-1..FD-11 recorded, H 5 checked, A8/A10/B9 annotated, D6/P6/P7 PASS from #403's CI.
- `deferred-work.md` -- the four FD-10 entries RESOLVED in part. `sprint-status.yaml` -- 22-6 done, 20-9 in-progress. `spec-22-6-…md` -- rewritten as done.

## Tasks & Acceptance

**Execution:**
- [x] `deploy/coolify/supabase/docker-compose.yml` -- A8 header, B9 level, the relay bound -- FD-10.
- [x] `scripts/ci/door-check.sh`, `.github/actions/deploy/action.yml`, `.github/workflows/pipeline.yml` -- the post-deploy door assertion -- FD-10, DW 19.1 entry.
- [x] `test/self-hosted-stack.test.ts`, `test/coolify-deploy.test.ts` -- pin all four -- I/O matrix.
- [x] `deploy/coolify/supabase/production.env.example`, `DEPLOY.md` -- production's configuration, placeholders only.
- [x] Planning and status files as in the Code Map.

**Acceptance Criteria:**
- Given the rendered `kong.yml`, when any auth route's chunks run, then GoTrue's request carries `X-Forwarded-For` equal to the resolved client, and no non-auth service sets it.
- Given every `ngx.log` in Kong's Lua, then its level is `ngx.CRIT`.
- Given production's deploy job, when the door is open in either switch or unreadable, then the job fails after the web deploy, and staging's job never runs the check.

## Spec Change Log

- Review 1 (2026-12-02; two layers, Blind Hunter and Edge Case Hunter, at the founder's subagent limit of two): no intent change. Patched: the A8 chunk also writes `ngx.var.upstream_x_forwarded_for` (in case Kong 2.8's runloop computes the forwarded header before plugins run) and skips a nil client; a premature relay timer logs `PREMATURE`; door-check reads a non-JSON body as `unreadable`, resets its answer per try, stops at any definite answer, uses `psql -w`, and runs after an earlier failed step too (`!cancelled()`). Not changed, recorded: the bound is per worker and resets with a config reload (one worker, DB-less, no reload outside a restart); a timer nginx drops after scheduling could pin a slot until restart (`lua_max_running_timers` far above eight); `BUSY` lines are bounded by Kong's per-IP mail limit; the per-phase 15 s timeout holds a slot up to about 45 s; a spoofed-header case and the timer-failure paths are proved only on a running Kong (checklist step 11); the check reads whichever GoTrue answers, which after CI's stack restart is the new one (GoTrue's environment is never changed by CI). Epic AC Auditor: the deviations section lists all three epic ACs as pending; Unrun DB Test Auditor: no DB test, migration function or Edge Function changed; Verification Gap: folded into *Not run here*.

## Design Notes

**Why pg_net for GoTrue's switch.** The deploy job reaches Postgres and the Coolify API only; a deploy-only token cannot read an environment, and a `read:sensitive` token in GitHub would hold every stack secret (H-9). Kong 404s `/auth/v1/settings` (AD-22). So Postgres, inside the stack's network, asks GoTrue's `/settings` with `net.http_get`, as the cron reaches `notify`. This reads the running GoTrue's effective `disable_signup`, which the auth entrypoint ties to `SHIFT_DISABLE_SIGNUP` (any spelling but `true`/`false` refuses to start). First proved on production's first deploy (`postgres` executing `net.http_get` is assumed from `invoke_notify`'s use of `net.http_post`).

**Why the bound is built, not only accepted.** It is ten lines, keeps the client's answer and is pinned by the stand-in; FD-1 accepts the residual DoS above it. Eight leaves GoTrue (0.25 CPU in production) a handful of concurrent signups; a real request inside a burst gets no mail, which is better than staging's 35 s of 504s for sign-in too. The count is per worker, and Kong runs one.

**Deferrals addressed to 20.9 (inputs).** Answered here: the four FD-10 entries (code built; each open only for its first sight on a running stack). Still open, each before the go unless marked, owner in brackets: the router's security review; image digest pinning (stack, `busybox`, `edge-runtime`, the functions' npm lock and source hash); a dedicated migration role; Kong 2.8.1's support status; the functions' body-size cap; `shift-web`'s base-image refresh; COOP/CORP; the tailnet and Coolify team separation of the environments (security review); the whole-stack restart on a functions release, and the backup gate's automation or `PRE_MIGRATION_BACKUP_FOR` [founder]; an older approval deploying over a newer release; Tailscale's workload identity (consider); the compose drift check (consider); the runbook rewrite (§0–§5, the hosted leftovers) [dev, a later 20.9 change]; the pg_net revoke as `supabase_admin` [operator, step 6]; Coolify's own data backup and the full off-host drill [operator, H-11, steps 12–13]; UptimeRobot, Coolify notifications and a heartbeat [founder: the alert channel, step 14]; production's two Resend keys [founder, step 2]; the landing's deploy [operator, step 15]; A9/H 3 and B2's production probe [operator, step 17]. 20.9 cannot be `done` while any is unanswered.

**Operator checklist (in order).** Each step names its input; none runs before the founder's go for production.
1. *Input: production DNS* — A records (no AAAA) for `app.<domain>`, `api.<domain>`, `<domain>` and `www.<domain>`.
2. *Input: the production Resend domain* — verify it; issue two sending-only keys (`notify`, GoTrue).
3. Coolify: project `shift-production`; the stack from the repository's compose with `production.env.example`'s values, Kong's domain `https://api.<domain>:8000`; generated secrets checked on the host to share nothing with staging (§9.11, H-6); `SHIFT_PROXY_CIDR` from the stack's own network after the first start (§9.9).
4. The `shift-web` application on `https://app.<domain>` (§9.7, §9.11), and GHCR's read credential.
5. Over the tailnet, outside the pilot's working hours: migrations from nothing (§9.4 order rules), then GoTrue restarted; Vault's two invoke secrets armed (§3a, §3b, G4).
6. The pg_net revoke as `supabase_admin` (DW, 0077's withdrawal).
7. The `production` GitHub Environment (§8.2, §9.16), reviewers required.
8. The pilot organization provisioned (§7.2) and its admin's first sign-in.
9. `DEPLOY_ENABLED=true`; the first run's production job read end to end; its door check passes (§8.1 step 13).
10. DEPLOY §6's checks and `smoke-production` pass; `verify-exposure.sh` from outside shows only 80 and 443 over IPv4 and IPv6.
11. A8, B9 and the bound seen on staging, then production: the audit row's address (§9.9), also for a request that sends its own spoofed `X-Forwarded-For`; a `crit` relay line; no `BUSY` in normal use. A failure here is a dev fix before the go.
12. *Input: the B2 bucket and key (H-11)* — `/etc/shift-ops/production.env`, `OFFSITE=rclone`, one backup proved (§9.12); Coolify's own data backed up.
13. The full restore drill from the off-host copy in a throwaway stack, timed against the RTO (§9.12).
14. *Input: the alert channel (ntfy by default, H-13)* — the alert hook, Coolify's notifications, the uptime checks on production's names (§9.13).
15. The landing built and deployed for production (§9.14, the founder's dated texts).
16. The founder's go: the pilot starts.
17. Separately, before any opening of signup: H 2–5d (§9.15), B2's probe on production, H 3's Resend budget; then FD-12.

## Verification

**Commands:**
- `pnpm exec vitest run test/self-hosted-stack.test.ts test/coolify-deploy.test.ts test/resource-hygiene.test.ts test/supabase-scaffold.test.ts test/key-hygiene.test.ts test/ci-scripts.test.ts test/host-ops.test.ts test/static-hosting.test.ts` -- green.
- `pnpm lint`, `pnpm typecheck` -- clean.
- ShellCheck of `scripts/ci/door-check.sh` -- CI (not installed here).

**Results (2026-12-02, after review 1):** the eight files above pass (3492 passed, 21 skipped: `static-hosting`'s build-output cases, which need `pnpm build`); `pnpm lint` and `pnpm typecheck` clean.

**Not run here:** Kong itself (the closure form, `ngx.CRIT`, the header on the pinned image), `door-check.sh` against a real Postgres and pg_net, any DB or e2e file. Gitleaks is the orchestrator's before the push.
