#!/usr/bin/env bash
# Story 20.9 (SECURITY-REVIEW-EPIC-19.md, D-S5 FD-10; deferred-work, the 19.1
# entry): after a production deploy, production's signup door is still shut.
# The job fails unless BOTH hold:
#   1. the database switch: `select open from private.signup_settings` is
#      false, in exactly one row (migration 0066's default);
#   2. GoTrue's switch: the running GoTrue answers `"disable_signup":true`
#      on its own `/settings`, which is what `SHIFT_DISABLE_SIGNUP` unset or
#      `true` gives (the auth entrypoint refuses any other spelling).
#
# The runner reaches the database over the tailnet and nothing else of the
# stack (Kong's allow-list answers `/auth/v1/settings` with its 404, AD-22, and
# the deploy-only Coolify token cannot read an environment). So Postgres asks
# GoTrue, inside the stack's own network, with pg_net, the way the cron reaches
# `notify`: `net.http_get` queues the request, its answer lands in
# `net._http_response`, polled here. Nothing secret is sent or read.
#
# Opening production (DEPLOY.md §9.15, H 6) retires this check in the same
# reviewed PR that lets production build with VITE_SIGNUP_ENABLED.
#
# Inputs, from the environment: DB_URL (no password; PGPASSWORD). The wait for
# GoTrue's answer is bounded: DOOR_TRIES requests (3), each polled DOOR_POLLS
# times (12), DOOR_INTERVAL seconds apart (5): about three minutes at worst.
set -euo pipefail
: "${DB_URL:?DB_URL is required}"

sql() { psql "$DB_URL" -w -XAtq -v ON_ERROR_STOP=1 -c "$1"; }

open="$(sql "select coalesce(string_agg(open::text, ','), 'none') from private.signup_settings")" || {
  echo "::error title=Signup door::could not read private.signup_settings" >&2
  exit 1
}
if [ "$open" != "false" ]; then
  echo "::error title=Signup door::private.signup_settings.open is ${open}, not false: production's door is open in the database (DEPLOY.md §9.9, §9.15)" >&2
  exit 1
fi
echo "private.signup_settings.open is false"

answer=''
for _ in $(seq 1 "${DOOR_TRIES:-3}"); do
  answer=''
  id="$(sql "select net.http_get(url := 'http://supabase-auth:9999/settings', timeout_milliseconds := 5000)" 2> /dev/null || true)"
  if [[ "$id" =~ ^[0-9]+$ ]]; then
    for _ in $(seq 1 "${DOOR_POLLS:-12}"); do
      sleep "${DOOR_INTERVAL:-5}"
      answer="$(sql "select coalesce(status_code::text || ' ' || case when content is json object then coalesce(content::jsonb ->> 'disable_signup', 'absent') else 'unreadable' end, 'failed') from net._http_response where id = $id" 2> /dev/null || true)"
      [ -z "$answer" ] || break
    done
  fi
  # A definite answer either way ends the wait; anything else is tried again.
  case "$answer" in '200 true' | '200 false') break ;; esac
  sleep "${DOOR_INTERVAL:-5}"
done
case "$answer" in
  '200 true')
    echo "GoTrue answers disable_signup: true"
    ;;
  '200 false')
    echo "::error title=Signup door::GoTrue answers disable_signup: false: SHIFT_DISABLE_SIGNUP is set to open production's door (DEPLOY.md §9.9, §9.15)" >&2
    exit 1
    ;;
  *)
    echo "::error title=Signup door::could not read GoTrue's /settings through pg_net (last answer: ${answer:-none})" >&2
    exit 1
    ;;
esac
