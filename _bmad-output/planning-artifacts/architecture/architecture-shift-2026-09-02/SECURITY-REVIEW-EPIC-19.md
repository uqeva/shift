# Security review checklist: Epic 19 (self-service signup)

- **Status:** checklist, written by Architect pass 2 (AP2) on 2026-11-21. **The D-S5 review ran on 2026-12-01 (story 22.6)** over 19.1–19.5 and 22.1–22.5: its result is the section *D-S5 review* at the end, row by row. Production signup stays shut until section H is complete and the founder says go. **The founder decided FD-1 to FD-11 at the recommended defaults on 2026-12-02, and gave FD-12 (the go) the same day: open production signup as soon as production stands up, with H 4 waived by the founder until the first real signups (H 4 below). Story 20.10 built H 6 step 1.**
- **Used by:** the `security-review` of 19.1–19.5 that D-S5 requires before production opens (ratified 2026-11-21), and each 19.x story's code review for its own rows.
- **Governing ADs:** AD-10, AD-11, AD-12, AD-16, AD-17 and AD-21–AD-25 in `ARCHITECTURE-SPINE.md`.
- **This repository is public.** The review records findings and evidence. It never records host addresses, CIDRs, keys or tokens. **The founder decided on 2026-11-23 that it stays public** (free CI; nothing secret is in it).
- **Founder decisions of 2026-11-23** (`founder-decisions-2026-11-23.md`), recorded where they bind: the UX review accepted (F2: no email invitations; O2: a terms and privacy link on `/registracija`, H item 5b); 19.5's deletion rules, circuit breaker, kept revoked feed tokens, 30-day attempts purge and suspension shown in history, accepted (F1, E3); the Vault arming that never puts a secret into a statement (G4); no reminders for a banned or deleted account (G5); the calendar feed's per-IP limit (A7a); 16.5's token risks signed off (G6).

Each row needs evidence: a test that runs in CI, a probe run on the local stack or on staging, or a file and line. "Looks right" is not evidence.

## A. The door (AD-21)

| # | Check | Evidence |
|---|---|---|
| A1 | The compose defaults `SHIFT_DISABLE_SIGNUP` and `SHIFT_MAILER_AUTOCONFIRM` to `true`. `production.env.example` keeps both `true`. The parity test fails otherwise | test |
| A2 | The auth entrypoint refuses any boolean that is not exactly `true` or `false`. The test tries `0`, `f` and `False`. With signup on, it refuses to start unless all of these hold: autoconfirm off, SMTP set, the before-user-created hook on, `GOTRUE_RATE_LIMIT_HEADER` set, `OTP_EXP` of 3600 or less, `OTP_LENGTH` 10, and each template URL serving `token_hash` | test (runs the wrapper) |
| A3 | `private.signup_settings.open` defaults to false. No session role holds any privilege on the table | catalog test |
| A4 | `require-config.mjs` refuses `VITE_SIGNUP_ENABLED=true` for production | test |
| A5 | The hook refuses a synthesized address, an address whose local part fails the username check, a closed door and the accounts ceiling, all with one message. It writes nothing. Its execute grant is `supabase_auth_admin` only | DB test, catalog |
| A6 | `POST /admin/users` (admin-auth's `createUser`) still works with the hook on, so the hook does not run there | local-stack probe |
| A7a | **Decided 2026-11-23 (founder).** The calendar feed (16.4, not a signup route) is limited too: 120 a minute per client IP on its own route `functions-v1-calendar-feed`, `limit_by: ip` through the same client-IP chain (A8), every other function unlimited | `test/self-hosted-stack.test.ts` (the route, the plugin, which paths take it); 20.5 probes the 429 on the stack |
| A7 | Kong's `rate-limiting` is on the four routes, with the staging values, `limit_by: ip` and `hide_client_headers`, and it answers 429 when exceeded. No Traefik label middleware exists (Coolify would chain it onto every route) | Kong render test, rehearsal probe |
| A8 | GoTrue's per-IP limit and its audit log see the client address, not the proxy. `KONG_TRUSTED_IPS` is the proxy network only, never `0.0.0.0/0` or `::/0`. A client-sent `X-Real-IP` and a spoofed `X-Forwarded-For` are not trusted | staging probe |
| A9 | `GOTRUE_RATE_LIMIT_EMAIL_SENT` and `SMTP_MAX_FREQUENCY` are set explicitly. The budget fits Resend's plan together with `notify`'s volume | config, figures |
| A10 | **An accepted denial of service is decided.** One actor can exhaust `accounts_per_day`, the stack-wide email budget or the organization ceiling, and that shuts signup or recovery for everyone. IPv6 rotation inside one /64 escapes per-address limits. Record the production values, the alert (`signup-report.sql`), and whether the host serves AAAA | founder decision at D-S5 |

## B. Anti-enumeration (AD-22)

| # | Check | Evidence |
|---|---|---|
| B1 | Through Kong, signup, recover and resend each answer `200 {}` with identical header names and values for four addresses: new, known confirmed, known unconfirmed and synthesized. `KONG_HEADERS=off`: no `Via`, `Server` or `X-Kong-*` header | probe on 20.1's rehearsal stack, then staging (19.2) |
| B2 | The timing class is uniform for the same four. Kong answers first and relays in the background. If that cannot be proven, founder decision F1 is recorded | probe |
| B3 | A synthesized, malformed or unreadable body never reaches GoTrue on the three routes | probe and Kong render test |
| B4 | Kong's `/auth/v1/` is an allow-list. `otp`, `magiclink`, `reauthenticate`, `invite`, `authorize`, `callback`, `factors`, `sso`, a GET on `verify`, and path variants (trailing or doubled `/`, `;`, percent-encoding) all answer 404 | probe |
| B4a | `POST /auth/v1/verify` passes only `{token_hash, type}`. An email-plus-code body is refused before GoTrue. OTP expiry is 3600 or less, and its length is 10 | probe, config |
| B4b | `PUT /auth/v1/user` with `email` or `phone` is refused by Kong. A password change still works | probe |
| B5 | A password grant gives `invalid_credentials` for an unknown address and for a wrong password alike | probe |
| B6 | `create_organization` answers `SLUG_UNAVAILABLE` for a taken slug and for a reserved slug with the same shape. It is limited per account and per IP | DB test |
| B7 | No anonymous read path lists or confirms organizations or slugs. `has_function_privilege('anon', …)` lists nothing new | catalog test |
| B8 | **Accepted residual:** a password grant for a known address takes a bcrypt comparison that an unknown one does not. Measure it on staging and record whether the founder accepts it | probe, founder |
| B9 | A masked GoTrue failure is still visible: Kong logs the upstream status as a fixed code without the address | log check |

## C. Identity (AD-12, AD-16)

| # | Check | Evidence |
|---|---|---|
| C1 | The three homes of the synthesized-address predicate (SPA, SQL, Kong's rendered Lua) agree on `test/fixtures/synthesized-addresses.json`: mixed case, a subdomain, a trailing dot, look-alikes (`shift.invalid.example`, `xshift.invalid`), and malformed addresses (two `@`, quotes) | test |
| C2 | Renaming an email identity is refused by `members_username_follows_email_identity` (23514 `SIGN_IN_IS_EMAIL`), through `admin-auth` (409, no auth call) and through a direct PATCH alike | DB test, function test |
| C3 | `resetPassword` never sends `email`. A reset Founding Admin must set a password at the next sign-in | function test |
| C4 | Username sign-in for every existing account is unchanged with signup on | e2e and probe |
| C5 | No session can change its sign-in address (B4b), so neither kind can become the other | probe |
| C6 | Email links use `token_hash` and are verified by POST, on a click. No session token appears in a URL. Opening a link with a GET, or loading `/potvrda`, consumes nothing | probe |
| C7 | The allow list and the site URL are the app origin only. A link cannot redirect anywhere else | config |
| C8 | A confirmed signup holds only a password the confirming person chose. A stranger who signed the same address up first, unconfirmed, cannot leave their password on the account the owner confirms (GoTrue v2.196.0 keeps the first signup's password on a repeat signup). Added by the security review of 19.2. **Decided and built by 19.3** (founder decision 2026-11-21: confirmation forgets the password; see the 19.3 rows below), CI green (PR #349) | DB or e2e test |
| C9 | After a link is used, the page names the address now signed in before anything is created, so a forwarded link (login CSRF) or a device already signed in as another account is visible. Added by the security review of 19.2 | e2e |

## D. Creating an organization (AD-23)

| # | Check | Evidence |
|---|---|---|
| D1 | The function takes no organization id, member id or address. Execute is `authenticated` only | catalog |
| D2 | It is refused for an unconfirmed account, for a username identity, for an account with `must_set_password`, and for an account that already has a member row in any organization | DB test |
| D3 | Two concurrent calls from one account create one organization. `founded_by` is unique | DB test |
| D4 | The 24-hour ceiling and the per-account attempts limit hold under concurrency. A limit commits its attempt row | DB test |
| D5 | The new organization holds no team, shift type, pattern, hour band or setting beyond FR-74's annual leave. Its row set equals an operator-provisioned organization's | DB test |
| D6 | A self-provisioned fixture organization passes all of `test/rls-isolation.test.ts`, in both directions against the pilot fixture | DB suite |
| D7 | `search_path = ''` and every name is qualified. No dynamic SQL | source pin |

### Story 19.3's evidence (as built 2026-11-21; every DB and e2e case was written unrun and passed on CI's first run, PR #349, run 44960497114)

| # | Evidence |
|---|---|
| B6 | `test/create-organization.test.ts` "answers a taken and a reserved slug alike": one shape, one proposal, both counted. The per-IP limit is Kong's route (A7); the per-account limit is the "past the account's attempts" case. Source pin: `test/supabase-scaffold.test.ts` (0071 block) |
| B7 | `test/create-organization.test.ts` catalog case: `anon` executes none of 0071's functions, no session role holds a privilege on `private.organization_attempts`. `create_organization` answers only `auth.uid()`'s own state and lists nothing |
| C8 | 0071's `private.forget_password_on_confirmation` (a hash the confirming UPDATE leaves unchanged only, so a password set in the same update is kept). Recorded edges: autoconfirm would forget every signup password (the AD-21 entrypoint refuses autoconfirm with signup open; `config.toml` pins confirmations on); an identity unlink resets `email_confirmed_at` (`/user/identities` is not on Kong's allow-list). Also (BEFORE UPDATE OF `email_confirmed_at` on `auth.users`), read against GoTrue v2.196.0's `User.Confirm`, `User.Authenticate` and `PUT /user`. `test/signup-account.test.ts`: the stranger's first password and the owner's repeat signup's are both refused after the confirmation, the password set with `PUT /user` signs in; the database case nulls only a first, non-synthesized confirmation. `/potvrda`'s signup link is the password form (`e2e/tests/auth/signup.spec.ts`). Security review 2 of 19.3 read every `email_confirmed_at` writer in GoTrue v2.196.0 (all through `User.Confirm`, two columns, so no route confirms and sets a hash in one UPDATE; admin `updateUserById` keeps its password by a later UPDATE, admin `createUser` of a real address loses it), its migrations (none recreates `auth.users` or its triggers), and existing accounts (only the null-to-set transition acts, so confirmed accounts, the founder's and the pilot's included, keep their passwords) |
| C9 | Not decided here (19.3 D3): step 1 names the signed-in address (`Prijavljuješ se adresom …`) and shows it beside *Odjava* before anything is created (`e2e/tests/auth/signup.spec.ts`). Whether a forwarded link is acceptable stays with D-S5 |
| D1 | `test/create-organization.test.ts` catalog case: the eight argument names, definer, `search_path=""`, `authenticated` only. Source pin: no id or address parameter |
| D2 | `test/create-organization.test.ts`: unconfirmed, username identity, `must_set_password`, banned, already a member and no account all answer 42501 `ORGANIZATION_NOT_CREATABLE`, with no attempt row |
| D3 | `organizations_founded_by_key` (unique); `test/create-organization.test.ts`: two concurrent calls from one account found one organization (committed, cleaned up) |
| D4 | `test/create-organization.test.ts`: a shut door, the per-account attempts and the 24-hour ceiling each answer `TRY_LATER` with the attempt row kept. Under concurrency the advisory lock serializes the count (source pin); a two-account concurrent ceiling case is not written |
| D5 | `test/provisioning.test.ts`: a self-provisioned and an operator-provisioned organization leave the same non-empty tables; `test/create-organization.test.ts`: the rows written, annual leave only |
| D6 | **Deferred to the D-S5 review** (19.3's Epic AC Deviations, `deferred-work.md`). Narrowed evidence: `test/create-organization.test.ts`'s sweep of every public table with an `organization_id`, both directions against the pilot |
| D7 | `test/supabase-scaffold.test.ts`: `search_path = ''`, no `execute` or `format(`, every write qualified |
| E4 | `authenticated` holds no UPDATE on `founded_by` (0004's column grants never name it; scaffold pin, catalog case). `anon` keeps Supabase's default table grant and meets no update policy, so row level security refuses it; `service_role` is the secret key's trusted role (AD-17), past row level security for every column. No policy inserts an organization; `signup_settings` and `organization_attempts` grant nothing |

### Story 19.4's evidence (as built 2026-11-22; the DB cases were written unrun and passed on CI, PR #354, run 45252333575)

| # | Evidence |
|---|---|
| D5 | Unchanged by 19.4: no step writes anything on founding, and every step's write is the shipped surface's own (spec 19.4, D9). `test/create-organization.test.ts` (19.3's case) still counts the rows a fresh organization holds; the new case "the onboarding card's one stored fact" founds one with `onboarding_dismissed = false`. The SPA's `onboarding` copy and the fresh organization's empty states pass a literal sweep (`test/resource-hygiene.test.ts`, "a fresh organization is told nothing pilot- or fire-specific"), and the shared add dialogs pre-select no kind, time, *Vrijedi od*, level or allowance (O3; node tests in `shift-types`, `rotation`, `members`) |
| E4 | `0074` adds one column grant, `update (onboarding_dismissed)`, which 0004's `organizations_update_by_own_active_admin` already confines to an active admin of the organization (scaffold pin; `test/rls-isolation.test.ts`'s granted-column list). `founded_by` still has no grant: the scaffold pins that no migration grants it, and the new create-organization case has the Founding Admin's `update … set founded_by` refused 42501. The SPA keeps `founded_by` as a boolean only (`foundedBySignup`), never the uuid |

## E. An account with no organization, and suspension (AD-10)

| # | Check | Evidence |
|---|---|---|
| E1 | A confirmed account with no claim reads zero rows from every table and view, is refused on every write, gets nothing from every executable function except `create_organization`, cannot write to Storage, and gets nothing from the four functions. The suite is enumerated from the catalog | DB suite (19.1) |
| E2 | `clearMustSetPassword` from such an account changes nothing but its own flag | function test |
| E3 | A suspended organization: its existing tokens read nothing at once, a new sign-in or refresh is refused, the feed answers 404, no reminder or notification is written or sent, and queued rows settle `ORGANIZATION_SUSPENDED`. The catalog sweep runs as a suspended admin. Only `private.organization_live` names `suspended` | DB test, source pin |
| E4 | No session can write `organizations.suspended`, `founded_by` or `signup_settings` | catalog test |

## F. Housekeeping and the operator (AD-25)

| # | Check | Evidence |
|---|---|---|
| F1 | The job deletes only accounts with no member row that are past 7 days (unconfirmed) or 30 days (confirmed). **Accepted by the founder 2026-11-23** as built: email identities only, never banned, never a `founded_by`, 7 days from the last link, 30 from confirmation, the circuit breaker; revoked feed tokens kept; `organization_attempts` purged after 30 days; suspension shown only as two history entries | DB test |
| F2 | An account that is inside `create_organization` is skipped and never deleted (`skip locked`, then the re-check) | DB test |
| F3 | No session role can execute the job's function | catalog |
| F4 | The operator scripts work only over the tailnet and change only `suspended` | runbook |

### Story 19.5's evidence (as built 2026-11-21; every DB case was written unrun and passed on CI's first run, PR #352, run 44978789771)

Migration `0073_housekeeping_and_suspension.sql`. Beside the unrun DB files, the whole migration chain 0001–0073 and the four operator scripts (19.5's three and `provision-organization.sql`) were applied to an in-process PGlite over a stand-in for Supabase's platform schemas, and the housekeeping and suspension behaviour below was exercised there (single connection: the lock races are CI's alone).

| # | Evidence |
|---|---|
| E3 | `test/suspended-organization.test.ts`: the catalog sweep of 19.1, moved to `test/catalog-sweep.ts`, run as an admin of the pilot suspended by `suspend-organization.sql` (zero rows from every table and view, every write refused, the same answer from every executable function with real and absent ids, no Storage read or write); the hook answers `SIGN_IN_REFUSED` for its members only; the feed lookup answers null; `reminder_inputs` omits, `enqueue_shift_reminders` skips, `notify_members` queues nothing; `push_devices_for_send` answers `inactive`; the claim settles a queued row `ORGANIZATION_SUSPENDED` and never sends it, after unsuspending too. Source pin (`test/supabase-scaffold.test.ts`, 0073 block): only `private.organization_live` names `suspended` in any function body, and each of the nine re-created callers equals its latest definition word for word but for the check |
| E4 | `suspended` is outside every column grant (scaffold pin; `has_column_privilege` case); an admin's update is refused 42501 and `anon`'s matches no row (no update policy). `service_role` is the secret key's trusted role (AD-17), as for `founded_by`; the test asserts it holds the privilege, so a change is a decision |
| F1 | `test/housekeeping.test.ts`: stale unconfirmed (8 days, or a link last re-sent 9 days ago) and confirmed (31 days) email identities go, and the returned counts equal, by kind, a count taken just before by the stated rule (a second run answers zero); 6 and 29 days, a link re-sent 2 days ago, a banned account (confirmed or not), a late confirmation, accounts with a member row (confirmed or not), synthesized accounts (member or not, a subdomain, upper case, a trailing dot), no address, a malformed address and an organization's `founded_by` stay; a Founding Admin made by `create_organization` 45 days after confirmation stays; identities cascade; attempts older than 30 days go. One failing account (a restricting foreign key) is counted `failed` and the rest still go (DB case, PGlite). Above seven times `accounts_per_day` candidates the job deletes nothing and fails `HOUSEKEEPING_HALTED`, so an emptied `members` table cannot empty `auth.users` (DB case, PGlite, scaffold pin; security review 2026-11-22) |
| F2 | `test/housekeeping.test.ts`: an account held `for update` (AD-23 step 1) or by an uncommitted member insert (its foreign key's key share lock) is skipped, then deleted once released. Source pin: the lock, then a new statement's re-check, then the delete, which itself re-checks |
| F3 | `test/housekeeping.test.ts` and `test/provisioning.test.ts`: no session role executes `private.delete_abandoned_accounts()`; a definer with `search_path = ''`; the `housekeeping` job is `15 3 * * *`, run as the function's owner, who holds DELETE on `auth.users` |
| F4 | Scaffold pin: each script is one `do` block reading the slug from a setting, and writes `organizations.suspended` alone; `signup-report.sql` is one `select` that writes nothing. `test/suspended-organization.test.ts` runs all three (an unknown and a missing slug refused; only the column and two audit rows change). DEPLOY.md §9.10 is the runbook (over the tailnet only) |

## G. Secrets and logs (AD-17, NFR-27)

| # | Check | Evidence |
|---|---|---|
| G1 | GoTrue's SMTP key is its own sending-only, domain-restricted Resend key per stack, held only in the auth resource's Coolify environment | runbook, key-hygiene test |
| G2 | No email address, password or `token_hash` is written to Kong's, Traefik's, GoTrue's or the SPA's logs beyond GoTrue's own audit table | staging log search |
| G3 | The SPA bundle check still passes. No new key is in the bundle | CI |
| G4 | **Decided 2026-11-23 (founder; epic 17 retro A3 (a)).** An invoke secret never enters a statement: DEPLOY.md §3a, §3b and §9.5 send it as `COPY … FROM STDIN` data into a temporary table and call `vault.create_secret((select value from arming), …)`, so `log_min_error_statement`, `log_statement = all`, `pg_stat_activity` and `pg_stat_statements` never hold it (§3a, *A secret never enters a statement*) | `test/self-hosted-stack.test.ts` runs each arming block under bash |
| G5 | **Decided 2026-11-23 (founder; epic 17 retro A3 (b)).** A member whose auth account is banned or deleted is sent no reminder: `0075` adds the feed's account check to `reminder_inputs` and `enqueue_shift_reminders` (reverses 17.2 Design Note 9) | `test/shift-reminders.test.ts`, scaffold diff against 0073 |
| G6 | **Signed off 2026-11-23 (founder; epic 16 retro A1).** 16.5's accepted risks: the feed token in the Google `cid` link and in the OS clipboard | `deferred-work.md` (16.5 review 2) |

## H. Production opening (D-S5): every box, then the founder's go

- [ ] 1. A through G are reviewed, each with evidence, and nothing is open at high severity. *Reviewed 2026-12-01 (22.6, below): nothing open at high severity; checked once the cases 22.6 wrote unrun (D6, P6, P7) pass on CI.* *CI ran them green on 2026-12-01 (PR #403, run 46736135812), so this box's condition is met; it is left for the founder's H review to tick.*
- [ ] 2. The limits are verified on the production stack's own configuration: the production values of the Kong limits, the GoTrue limits and `signup_settings`.
- [ ] 3. The Resend plan's volume has been checked against the D-S3 ceiling plus `notify` (D-S4's cost risk).
- [ ] 4. Backups (20.7) and monitoring (20.8) run on production. **WAIVED BY THE FOUNDER on 2026-12-02, until the first real signups; not met.** The founder waives the off-host copy of the backups (B2, H-11) and the ntfy alert channel (H-13) for the opening, accepts the risk of losing early users' data if the host dies, and will set up B2 and ntfy when the first person registers (the daily signup report, DEPLOY.md §9.17, says when). Condition: the waiver ends at the first real signup; this box stays unchecked until B2 and ntfy run on production. Production's local nightly sets and the on-host jobs check (DEPLOY.md §9.12, §9.13) are not waived.
- [x] 5. The decision on a second factor for email identities is recorded (spine, Deferred). F1 (timing, if Kong cannot relay) and A10 (accepted denial of service) are decided. *Checked 2026-12-02 (the founder's decisions, below): the second factor is FD-5 (none at opening; revisit before an email identity holds an organization's admin role beyond a personal account) and A10 is FD-1 (accepted at P-12's limits, with the circuit breaker, the daily report, no AAAA). F1 is not needed while Kong answers the mail routes itself and relays (B2, B3); if B2's production re-run fails, F1 is decided then and this box reopens.*
- [ ] 5a. Production restores only from production dumps; a staging dump would carry `signup_settings.open = true`.
- [x] 5b. **A terms and privacy link is on `/registracija`** (founder decision 2026-11-23, UX review O2). Required before production signup opens; staging shows none. Its text and URL are the founder's and legal's. *Checked 2026-12-01 (22.5, #402):* the sentence and both links (`e2e/tests/auth/signup.spec.ts`, `apps/web/src/lib/legal.test.ts`); `require-config.mjs` refuses an open door without `VITE_LEGAL_BASE_URL` in any environment (`test/ci-scripts.test.ts`, 22.5). Live on production is H 5d.
- [ ] 5c. **Self-service founds only personal accounts** (founder decision 2026-12-01, AD-29). `create_organization` writes `personal = true` and takes no slug (pinned by the scaffold test); a personal organization refuses a second member and any team in the database (Q32); a personal fixture passes the suite's isolation properties, enumerated from the catalog (D6, as 22.6 reinterprets it). The review covers stories 22.1–22.5 as well as 19.1–19.5 (story 22.6). *Checked by (2026-12-01):* `test/supabase-scaffold.test.ts` "founds only a personal account: personal = true, … and no slug answered (5c)"; `test/create-organization.test.ts` "a personal account holds one person" (CI green, #398); `test/personal-isolation.test.ts` (22.6, written unrun: **checked only once CI is green**). *`test/personal-isolation.test.ts` ran green on CI on 2026-12-01 (PR #403, run 46736135812).*
- [ ] 5d. **`VITE_CONTACT_EMAIL` and `VITE_LEGAL_BASE_URL` are set** for production's web build, and the landing is built with the founder's terms and privacy texts (AD-28 as amended 2026-12-01). *Checked by:* the operator, on production's own configuration after 20.9 (DEPLOY.md §9.15, *Before the go*). The code refuses what it can: production without a real `VITE_CONTACT_EMAIL` (`test/ci-scripts.test.ts`, 22.2), an open door without `VITE_LEGAL_BASE_URL` (22.5), and `build:production` of the landing with a missing or placeholder text, or a `[…]` blank left in one (`test/landing.test.ts`, 22.5). **Open:** the founder's texts still carry a blank effective date (spec 22.5, Verification).
- [ ] 6. **The founder says go.** *Given 2026-12-02 (FD-12), with H 4 waived as above. Step 1, the reviewed PR, is story 20.10 (branch `story/20-10-open-production-signup`, CI pending): `require-config.mjs` and the deploy action no longer refuse `VITE_SIGNUP_ENABLED` for production, the legal base and contact address stay required, and the post-deploy door check now checks the state production declares (`SIGNUP_DOOR`, DEPLOY.md §8.1 step 13). The operator's steps 2 onward are open.* Then, in this order (DEPLOY.md §9.15): a reviewed PR lets production build with `VITE_SIGNUP_ENABLED`; the operator sets the production GoTrue environment and restarts auth; then the operator opens `signup_settings` by SQL. Closing again is the reverse order. `signup_settings.open = false` alone stops new accounts and organizations at once.

## D-S5 review (story 22.6, 2026-12-01)

The review of 19.1–19.5 **and** 22.1–22.5 that D-S5 requires (epic 19 retro A3), run against this checklist with the evidence in the repository, CI's green runs and staging's probes of 2026-11-25 (epic 19 retro, *A2 progress*). Short paths: SHS `test/self-hosted-stack.test.ts`, CO `test/create-organization.test.ts`, CA `test/claimless-account.test.ts`, SO `test/suspended-organization.test.ts`, PI `test/personal-isolation.test.ts`, DW `deferred-work.md`. Every DB and e2e file named runs in CI's pipeline, where a skipped case fails the run (`scripts/ci/assert-no-skipped.mjs`).

**Verdicts:** PASS (evidence exists and ran: CI, or a staging probe); DEFERRED (an owner and a time are named; not a high-severity hole); FOUNDER (the row, or a finding on it, is the founder's to accept, with the recommended default in *Founder decisions* below). **Outcome:** of the 52 rows A–G, **42 PASS**, **5 DEFERRED** (A8, A9, B2, B9, G1), **4 FOUNDER** (A10, B8, C9, G2) and **1 PASS once CI is green** (D6, closed by this story with cases written unrun). Of epic 22's seven rows (P1–P7), 5 PASS and 2 PASS once CI is green (P6, P7). Nothing is open at high severity: each DEFERRED row has an owner before H 6 and is low or medium, and each FOUNDER row is an accepted-risk decision with its default below (FD-1 to FD-12; the FD prefix keeps them apart from rows F1–F4 and from H 5's "F1", which is row B2's timing fallback). The findings beside a passing row (E3's residuals, B5's banned-account timing) are founder items too. **Update 2026-12-02:** D6, P6 and P7 ran green on CI (PR #403), so they read PASS; the founder decided FD-1 to FD-11 at the recommended defaults (FD-12, the go, not given), which settles the four FOUNDER rows and H 5; story 20.9 built the dev halves of A8 and B9 and the relay bound, which stay DEFERRED until seen on a running stack, with A9, B2 and G1 (production and the operator).

### A. The door

| # | Verdict | Evidence |
|---|---|---|
| A1 | PASS | SHS "shuts the door by default, keeps it shut in production and opens it on staging alone"; compose `:-true`; `production.env.example` both `true` |
| A2 | PASS | SHS "refuses any boolean that is not exactly true or false…" and "refuses a half-built open door and names the guard"; staging started open with no `auth-entrypoint:` refusal (retro A2 (b)) |
| A3 | PASS | CA "holds the switch where no session role reaches it, closed by default"; 0066 `open … default false` |
| A4 | PASS | `test/ci-scripts.test.ts` "refuses VITE_SIGNUP_ENABLED for production, whatever the job asks for"; lifting it is H 6's reviewed PR |
| A5 | PASS | CA "refuses a closed door, a synthesized, malformed or unusable address and the ceiling with one answer, and writes nothing"; "lets the auth service alone execute the hook" |
| A6 | PASS | CA "creates a username identity through POST /admin/users with the hook on…" |
| A7a | PASS | SHS "limits the calendar feed to 120 a minute per client IP, on its own route only" |
| A7 | PASS | SHS "limits the mail routes, the token and verify routes and create_organization per IP…"; staging: the 6th mail request, the 16th verify and the 11th `create_organization` answered Kong's 429 (retro A2 (f)) |
| A8 | DEFERRED | The limiter half passes: SHS "refuses to start Kong trusting every address…"; staging proved per-client limits and ignored spoofed `X-Real-IP`, `X-Forwarded-For` and `Forwarded`. The audit half fails: `auth.audit_log_entries.ip_address` is empty (DW, *A8*). Owner: 20.9 (Kong also sets `X-Forwarded-For` on the auth routes, pinned by a render test), before H 6. **Built by 20.9 (2026-12-02):** every auth route's pre-function sets `X-Forwarded-For` to the resolved client and the relay sends it too (SHS "sends GoTrue the client Kong resolved as X-Forwarded-For on every auth route…"); the audit row's address is still to be read on a running stack (DEPLOY.md §9.9). **Seen on both stacks (2026-12-02):** the pinned GoTrue (v2.196) leaves `auth.audit_log_entries.ip_address` empty on every row, before and after the change, while its own request log (`remote_addr`) names the resolved client, a spoofed `X-Forwarded-For` ignored. **Redefined (operator decision 2026-12-02, PENDING the founder's confirmation):** A8's audit half is "the client's address is in GoTrue's request log, not the audit table"; by that definition it passes on both stacks (DEPLOY.md §9.9, *The client's address*; §9.16 step 11). If the founder does not confirm, it stays DEFERRED as a dev item |
| A9 | DEFERRED | Set explicitly: `GOTRUE_RATE_LIMIT_EMAIL_SENT=${SHIFT_AUTH_EMAIL_PER_HOUR:-10}`, `GOTRUE_SMTP_MAX_FREQUENCY=60s` (SHS pins the compose). The budget against production's Resend plan plus `notify` is H 3, with production's key (20.9) |
| A10 | FOUNDER | Production values: DEPLOY.md §9.15 (P-12). Alert: `signup-report.sql` daily (§9.10), which cannot tell one actor from many (DW, *signup-report*). AAAA: staging's names have none (DEPLOY.md §9.11); production's is 20.9's DNS. Also the relay's missing concurrency bound (DW, staging 2026-11-25). **Decided 2026-12-02 (FD-1, recommended default).** The concurrency bound was built by 20.9: at most eight relays in flight, the next logged `BUSY` and answered alike (SHS "relays at most eight at once…") |

### B. Anti-enumeration

| # | Verdict | Evidence |
|---|---|---|
| B1 | PASS | Staging run 2: one status, body and header set per mail route for all four kinds (retro A2 (d)); SHS pins `KONG_HEADERS=off`; `test/signup-probe.test.ts` tests the probe |
| B2 | DEFERRED | Kong answers before relaying (SHS "answers the mail routes itself, relays an email identity only, from a timer"); staging run 2 passed, spreads 0.4–1.0 ms, but run 1 failed the signup spread by 9 ms (read as noise at Kong's 0.1 CPU). Owner: the operator re-runs the probe on production before H 6 (DEPLOY.md §9.15); if it cannot pass, H 5's "F1" fallback is the founder's |
| B3 | PASS | SHS "answers the mail routes itself, relays an email identity only…" and the Lua predicate's vector case |
| B4 | PASS | SHS "is an allow-list under /auth/v1/: each route anchored, every other path and method Kong's 404"; the raw-path guard is a pre-function (DW, 19.1 review 1) |
| B4a | PASS | SHS "passes verify only as a rebuilt {token_hash, type}…"; OTP bounds pinned (SHS; `supabase/config.toml`) |
| B4b | PASS | SHS "refuses a PUT /user naming email or phone in any case, or unreadable, and passes a password change" |
| B5 | PASS | Staging: `400 invalid_credentials`, one header set, for an unknown address and a wrong password on confirmed, unconfirmed and banned accounts (retro A2 (d)). Finding to the founder: a banned account's wrong-password refusal takes ~213 ms against ~101 ms for an unknown address (and ~950 ms for a live account), so it is ~110 ms SLOWER than an unknown address and tells that a deactivated account exists (DW, *B5, with B8*) |
| B6 | PASS | Superseded by 22.1: no caller sends a slug. CO "writes `o-` and twelve of [a-z0-9], answers no slug, and never SLUG_UNAVAILABLE"; per-account limit (CO), per-IP limit (SHS) |
| B7 | PASS | CO "takes no id or address, runs as the owner with an empty search path, and is authenticated's alone"; 0086 grants no `anon` path |
| B8 | FOUNDER | Measured on staging: 840–900 ms (retro A2 (e)) |
| B9 | DEFERRED | Fails today: `KONG_LOG_LEVEL=crit` drops `AUTH_MAIL_RELAY` (DW, *KONG_LOG_LEVEL*). Owner: the next change to Kong's relay; recommended in 20.9, before H 6 (low severity: GoTrue's log still shows the failure). **Built by 20.9 (2026-12-02):** every `AUTH_MAIL_RELAY` line is written at `ngx.CRIT` (SHS "logs every line of its own Lua at crit…"); still to be seen in a running Kong's log |

### C. Identity

| # | Verdict | Evidence |
|---|---|---|
| C1 | PASS | `apps/web/src/features/auth/services/address.test.ts` (the SPA), CA (SQL), SHS (Kong's Lua), all on `test/fixtures/synthesized-addresses.json` |
| C2 | PASS | `test/signup-account.test.ts` "refuses a direct rename as the admin, with 23514 SIGN_IN_IS_EMAIL"; `test/email-identity-rename.test.ts` (409, no auth call) |
| C3 | PASS | `test/email-identity-rename.test.ts` "resetPassword never sends an address" |
| C4 | PASS | `e2e/tests/auth/sign-in.spec.ts` (admin and member sign in on the stack whose door is open) |
| C5 | PASS | As B4b |
| C6 | PASS | `e2e/tests/auth/signup.spec.ts` "Potvrda sends nothing on load, and a dead link names no address"; staging: links verified by POST, single use (retro A2 (c)) |
| C7 | PASS | SHS "builds every link on the site URL, which is the app origin"; `supabase/config.toml`; production's origin is 20.9's input |
| C8 | PASS | `test/signup-account.test.ts` "nulls an email identity's hash when it is first confirmed, and nothing else" |
| C9 | FOUNDER | Built: step 1 names the signed-in address before founding (`signup.spec.ts`). Open: the forwarded link and the already-signed-in device (DW, 19.2 entries) |

### D. Creating an organization (a personal account, since 22.1)

| # | Verdict | Evidence |
|---|---|---|
| D1 | PASS | CO catalog case: five arguments (0086), none an id or address, definer, `search_path=""`, `authenticated` only |
| D2 | PASS | CO "refuses every caller it may not serve with one code, and counts none of them" |
| D3 | PASS | CO "lets two concurrent calls from one account found exactly one organization" |
| D4 | PASS | CO "answers TRY_LATER for a shut door, and writes the attempt", the attempts and ceiling cases; the advisory lock is source-pinned. A two-account concurrent ceiling case is still not written (low) |
| D5 | PASS | CO "writes the organization and its Founding Admin, and nothing beyond annual leave"; `test/provisioning.test.ts` compares a personal and an operator-provisioned organization (22.1) |
| D6 | PASS | Closed by 22.6, reinterpreted (spec 22.6, Epic AC Deviations): PI founds a personal account through `create_organization`, fills it as a person does, and sweeps every public relation, every write verb, every executable function and Storage, outward against both seeded fixtures and inward from each one's admin and member. Written unrun; CI is its first run. CI ran it green on 2026-12-01 (PR #403, run 46736135812; the first run, 46732645627, failed one sweep case on the test's own arguments, fixed by `3e316b81`) |
| D7 | PASS | `test/supabase-scaffold.test.ts` (0071 block; 0086 "keeps 0071's path guard, lock, caller checks…") |

### E. No organization, and suspension

| # | Verdict | Evidence |
|---|---|---|
| E1 | PASS | CA's catalog sweep (tables, views, functions, Storage, the four Edge Functions) |
| E2 | PASS | CA; `test/admin-auth-boundary.test.ts` "clearMustSetPassword clears the CALLER's first-sign-in flag, and nobody else's" |
| E3 | PASS | SO (the sweep as a suspended admin, the hook, the feed, reminders, the claim). Residuals to the founder (DW, *suspension*) |
| E4 | PASS | SO "lets no session role write suspended"; CO (`founded_by`, and `personal` since 22.1: no column grant, no policy) |

### F. Housekeeping and the operator

| # | Verdict | Evidence |
|---|---|---|
| F1 | PASS | `test/housekeeping.test.ts`; accepted by the founder 2026-11-23 |
| F2 | PASS | `test/housekeeping.test.ts` "skips an account another transaction holds…" |
| F3 | PASS | `test/housekeeping.test.ts` "is executable by no session role and scheduled daily at 03:15 UTC (F3)" |
| F4 | PASS | SO "suspends and unsuspends by slug, changing that column alone…"; DEPLOY.md §9.10. Since 22.1 and 22.6 the operator also converts (§7.7) and erases (§7.8) a personal account, each by slug, each pinned by the scaffold and run in CO or PI |

### G. Secrets and logs

| # | Verdict | Evidence |
|---|---|---|
| G1 | DEFERRED | `test/key-hygiene.test.ts`. Staging's GoTrue and `notify` share one key (DW, 20.5 block). Owner: 20.9 gives production's GoTrue its own sending-only key (§9.15); the staging deviation is the founder's to accept |
| G2 | FOUNDER | Staging's log search was clean of passwords, token hashes and links in every log but one: GoTrue's container log names the address (DW, *G2*) |
| G3 | PASS | `test/coolify-deploy.test.ts`; the deploy action runs `check-bundle.mjs` |
| G4 | PASS | SHS "sends the value as the COPY's one data row and in no statement, in every arming block" |
| G5 | PASS | `test/shift-reminders.test.ts` "reads and writes nothing for a member whose account is banned or deleted…" |
| G6 | PASS | Signed off by the founder 2026-11-23 |

### Epic 22's additions (22.1–22.5, and 22.6's own)

| # | Check | Verdict | Evidence |
|---|---|---|---|
| P1 | The definer founds only a personal account, with no caller slug (H 5c) | PASS | `test/supabase-scaffold.test.ts` "founds only a personal account: personal = true, … (5c)"; CO (CI green, #398) |
| P2 | A personal account refuses a second member and any team, whoever writes, and `admin-auth` leaves no orphan account (Q32) | PASS | CO "a personal account holds one person" (own admin, owner, stranger in the policy's own words); `test/admin-auth-boundary.test.ts` "DELETES the account when a personal account refuses a second member" |
| P3 | No session writes `personal`; only the operator turns it false, never true | PASS | CO catalog case; scaffold "gives the operator a one-way conversion by slug" |
| P4 | The hidden-route guard is navigation, not a control: the control is P2 and RLS | PASS | `apps/web/src/router.test.ts` (every hidden route sends a personal account to *Danas*), `account-mode.test.ts` (an unread mode admits; only an organization read positively is sent away), `signup.spec.ts` (22.2) |
| P5 | The contact and legal inputs are build inputs, never committed, refused for production when missing (H 5d) | PASS | `test/ci-scripts.test.ts` (22.2, 22.5); `test/landing.test.ts` "production refuses a missing, unreadable, empty, placeholder or in-repository text, naming the input" |
| P6 | A personal account's emails and pushes name no organization and no slug | PASS | `test/notify-reminder.test.ts` (render, bare `/prijava` since 22.6); `test/notify-boundary.test.ts` real-claim case (22.6, written unrun) (green on CI, PR #403, run 46736135812) |
| P7 | Erasure on request deletes one personal account wholly, and nothing else (P-9) | PASS | `supabase/operator/delete-personal-account.sql`; scaffold pin; PI's erasure cases (written unrun: the erasure, and each refusal but `ERASURE_INCOMPLETE`, which no consistent scene reaches); DEPLOY.md §7.8 (green on CI, PR #403, run 46736135812) |

### Founder decisions (decided 2026-12-02: FD-1 to FD-11 at the recommended default; FD-12 given the same day)

**Decided 2026-12-02** by the founder, "po preporuci": FD-1 to FD-11 are accepted at the recommended default written in each row, as written. FD-12 (the go, H 6) was **not** given at first; **the founder gave it later on 2026-12-02**: open production signup as soon as production stands up, with H 4's off-host backups (B2) and alert channel (ntfy) waived until the first real signups (H 4 above). FD-10 makes story 20.9 the owner of its dev items; 20.9 built A8, B9, the post-deploy door assertion and the relay's bound on 2026-12-02 (rows A8, A10 and B9 above), each still to be seen working on a running stack.

| # | Decision | Recommended default | Founder, 2026-12-02 |
|---|---|---|---|
| FD-1 | **A10**, the accepted denial of service: one actor can exhaust `accounts_per_day`, the email budget or the founding ceiling; IPv6 rotation in a /64; AAAA on production. The Auth mail budget (`SHIFT_AUTH_EMAIL_PER_HOUR`, 10) is stack-wide, so a signup burst also spends the pilot's password-recovery mail for that hour | Accept at P-12's limits, with the circuit breaker (`open = false`) and a daily `signup-report.sql` in the first weeks; **no AAAA** for production's app and API names at opening, as staging; extend the report (one actor from many) after the first weeks | Accepted (recommended default) |
| FD-2 | **B8**, the 840–900 ms sign-in timing of a known address, and B5's banned-account timing (~110 ms slower than an unknown address) | Accept both: they tell only that an address has (or had) an account, on the sign-in path alone; signup, recovery and resend stay uniform. The budget is a request per guess under Kong's token limit: at P-12's values up to 1440 guesses an hour (about 34,000 a day) per client address, more with IPv6 rotation (FD-1) | Accepted (recommended default) |
| FD-3 | **C9** and the already-signed-in device: a forwarded `/potvrda` link signs the recipient into the sender's account; a link opened on a signed-in device replaces that session | Accept as built: step 1 names the signed-in address before anything is created, and the sender's account holds nothing of the recipient's | Accepted (recommended default) |
| FD-4 | **The suspension residuals**: a suspended member's unexpired token can change its own password and flag; a device row survives a sign-out while suspended; an email already claimed may still go | Accept all three: bounded by the token's lifetime, the member's own account only, nothing of the organization | Accepted (recommended default) |
| FD-5 | **A second factor** for email identities (spine, Deferred) | None at opening; revisit before email identities hold an organization's admin role beyond a personal account | Accepted (recommended default) |
| FD-6 | **Epic 17's A3** (the Vault arming's log risk, reminders to a banned or deleted account) | Already decided 2026-11-23 and built (G4, G5): confirm it closed | Accepted (recommended default) |
| FD-7 | **The text-acceptance record**: nothing records which version of the terms and privacy notice an account accepted (DW, 22.5) | No per-account record at opening (P-8's sentence, no checkbox); the texts carry their effective date, and the founder keeps each published version with its date outside the repository (a step of §9.15, *Before the go*); revisit with legal | Accepted (recommended default) |
| FD-8 | **G2**: GoTrue's container log names the address on sign-ins and mail | Accept: host-local, root-only, rotated (10 MB × 3); name it in the privacy notice | Accepted (recommended default) |
| FD-9 | **G1 on staging**: GoTrue and `notify` share one Resend key | Accept on staging; production gives GoTrue its own key (§9.15) | Accepted (recommended default) |
| FD-10 | **Owners of the dev and operator items** this review deferred: A8's audit address, B9's relay log level, the production door's post-deploy assertion (DW, 19.1 entry), the relay's concurrency bound, B2's production probe, A9's mail budget against production's plan (H 3) | 20.9 (dev) and the operator, before H 6 (DEPLOY.md §9.15, *Before the go*) | Accepted (recommended default) |
| FD-11 | **Inputs** for H 5d and H 3 (and the erasure confirmation of DEPLOY.md §7.8, step 1): the terms and privacy texts with their effective date, the provider line, `VITE_CONTACT_EMAIL` (`info@<domain>`), `VITE_LEGAL_BASE_URL`, production's sending domain and GoTrue key, the Resend plan | As P-7, P-8 and §9.15 say | Accepted (recommended default) |
| FD-12 | **The go** (H 6) | After 20.9 and every box of H, in §9.15's order | **Given 2026-12-02**: open as soon as production stands up; H 4 waived by the founder until the first real signups (B2 and ntfy set up then); not every box of H is checked |
