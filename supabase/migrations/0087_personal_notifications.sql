-- 0087_personal_notifications.sql
--
-- Forward-only. Once this file has been promoted past local it is never edited;
-- a correction is a new migration with a higher number.
--
-- Story 22.2 (AD-29, "Texts"): a personal account's emails and reminders name
-- no organization. `notify` renders every row from what the claim returns, so
-- the claim now returns the organization's `personal` (0086) beside its name,
-- as its LAST column. Nothing else changes: this is 0073's claim word for word
-- (the suspended settle, the belt-and-braces check, every filter and order),
-- with one returned column added.
--
-- A returned column set cannot change under `create or replace`, so the
-- function is dropped and created again (as 0043 and 0045 did), with 0073's
-- revokes and its one grant restated: `service_role` only, which `notify`
-- calls with.
--
-- Deploy order: either. `notify` reads `personal` leniently (a row without it
-- is an organization's), so the function may ship before this migration, and
-- this migration only adds a column the older function ignores.

drop function public.claim_notifications(integer);

-- 0073's claim, returning `organization.personal` last.
create function public.claim_notifications(p_limit integer)
returns table (
  id uuid,
  organization_id uuid,
  code text,
  subject_id uuid,
  recipient_member_id uuid,
  channel text,
  operands jsonb,
  attempts smallint,
  claimed_at timestamptz,
  email text,
  locale text,
  timezone text,
  slug text,
  organization_name text,
  subscriptions jsonb,
  personal boolean
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception using
      errcode = 'invalid_parameter_value',
      message = 'NOTIFICATION_LIMIT_INVALID';
  end if;

  update public.notification_outbox o
     set failed_at = now(),
         failure_code = 'ATTEMPTS_EXHAUSTED'
   where o.id in (
     select c.id
       from public.notification_outbox c
      where c.sent_at is null
        and c.failed_at is null
        and c.attempts >= 5
        and c.claimed_at < now() - interval '10 minutes'
      for update skip locked
   );

  -- 0073 (AD-10, story 19.5): a pending row, either channel, of a suspended
  -- organization is never sent, before the settles below, so it is the reason
  -- recorded. Not in flight, as below.
  update public.notification_outbox o
     set failed_at = now(),
         failure_code = 'ORGANIZATION_SUSPENDED',
         next_attempt_at = null
   where o.id in (
     select c.id
       from public.notification_outbox c
      where c.sent_at is null
        and c.failed_at is null
        and c.channel in ('email', 'push')
        and (c.claimed_at is null or c.claimed_at < now() - interval '10 minutes')
        and not private.organization_live(c.organization_id)
      for update skip locked
   );

  -- 0046 (A3): a pending row, either channel, whose recipient is not active
  -- today in their organization is never sent. Not in flight, as below.
  update public.notification_outbox o
     set failed_at = now(),
         failure_code = 'RECIPIENT_INACTIVE',
         next_attempt_at = null
   where o.id in (
     select c.id
       from public.notification_outbox c
      where c.sent_at is null
        and c.failed_at is null
        and c.channel in ('email', 'push')
        and (c.claimed_at is null or c.claimed_at < now() - interval '10 minutes')
        and not public.member_active_on(c.recipient_member_id, public.organization_today(c.organization_id))
      for update skip locked
   );

  -- 0070: a pending reminder whose shift has started (or whose `startsAt`
  -- cannot be read) is never sent.
  update public.notification_outbox o
     set failed_at = now(),
         failure_code = 'REMINDER_EXPIRED',
         next_attempt_at = null
   where o.id in (
     select c.id
       from public.notification_outbox c
      where c.sent_at is null
        and c.failed_at is null
        and c.code = 'SHIFT_REMINDER'
        and c.channel in ('email', 'push')
        and (c.claimed_at is null or c.claimed_at < now() - interval '10 minutes')
        and not coalesce(now() < private.reminder_starts_at(c.operands), false)
      for update skip locked
   );

  -- 0072: a pending reminder 15 minutes past its due instant (or written 20
  -- minutes ago) is never sent: it would arrive saying "in 2 hours" when it
  -- is not (story 17.3). Comparisons of instants, no zone arithmetic.
  update public.notification_outbox o
     set failed_at = now(),
         failure_code = 'REMINDER_LATE',
         next_attempt_at = null
   where o.id in (
     select c.id
       from public.notification_outbox c
      where c.sent_at is null
        and c.failed_at is null
        and c.code = 'SHIFT_REMINDER'
        and c.channel in ('email', 'push')
        and (c.claimed_at is null or c.claimed_at < now() - interval '10 minutes')
        and private.reminder_late(c.operands, c.created_at)
      for update skip locked
   );

  -- 0070: a pending reminder whose lead the member turned off is never sent.
  update public.notification_outbox o
     set failed_at = now(),
         failure_code = 'REMINDER_TURNED_OFF',
         next_attempt_at = null
   where o.id in (
     select c.id
       from public.notification_outbox c
      where c.sent_at is null
        and c.failed_at is null
        and c.code = 'SHIFT_REMINDER'
        and c.channel in ('email', 'push')
        and (c.claimed_at is null or c.claimed_at < now() - interval '10 minutes')
        and not private.reminder_lead_on(c.organization_id, c.recipient_member_id, c.operands ->> 'lead')
      for update skip locked
   );

  -- 0070: a pending reminder email whose switch went off after it was
  -- queued (0069's predicate) is never sent.
  update public.notification_outbox o
     set failed_at = now(),
         failure_code = 'EMAIL_TURNED_OFF',
         next_attempt_at = null
   where o.id in (
     select c.id
       from public.notification_outbox c
      where c.sent_at is null
        and c.failed_at is null
        and c.code = 'SHIFT_REMINDER'
        and c.channel = 'email'
        and (c.claimed_at is null or c.claimed_at < now() - interval '10 minutes')
        and not private.reminder_email_on(c.recipient_member_id)
      for update skip locked
   );

  -- 0044: a pending email row whose recipient or organization turned email
  -- off is never sent.
  update public.notification_outbox o
     set failed_at = now(),
         failure_code = 'EMAIL_TURNED_OFF',
         next_attempt_at = null
   where o.id in (
     select c.id
       from public.notification_outbox c
      where c.sent_at is null
        and c.failed_at is null
        and c.channel = 'email'
        and (c.claimed_at is null or c.claimed_at < now() - interval '10 minutes')
        and (
          exists (
            select 1
              from public.organizations org
             where org.id = c.organization_id
               and not org.email_notifications
          )
          or exists (
            select 1
              from public.notification_settings s
             where s.organization_id = c.organization_id
               and s.member_id = c.recipient_member_id
               and not s.email
          )
        )
      for update skip locked
   );

  -- 0045: a pending push row whose member has no device left (turned off on
  -- the last one, signed out, or every one gone) has nowhere to go. Not in
  -- flight, as above.
  update public.notification_outbox o
     set failed_at = now(),
         failure_code = 'PUSH_NO_SUBSCRIPTION',
         next_attempt_at = null
   where o.id in (
     select c.id
       from public.notification_outbox c
      where c.sent_at is null
        and c.failed_at is null
        and c.channel = 'push'
        and (c.claimed_at is null or c.claimed_at < now() - interval '10 minutes')
        and not exists (
          select 1
            from public.push_subscriptions s
           where s.organization_id = c.organization_id
             and s.member_id = c.recipient_member_id
        )
      for update skip locked
   );

  return query
  with claimed as (
    update public.notification_outbox o
       set claimed_at = pg_catalog.clock_timestamp(),
           attempts = o.attempts + 1
     where o.id in (
       select c.id
         from public.notification_outbox c
        where c.sent_at is null
          and c.failed_at is null
          and c.channel in ('email', 'push')
          and c.attempts < 5
          and (c.next_attempt_at is null or c.next_attempt_at <= now())
          and (c.claimed_at is null or c.claimed_at < now() - interval '10 minutes')
          -- Belt and braces, as 0044: a row the settles above skipped (locked
          -- by a concurrent run) is still never returned while its channel
          -- cannot deliver, nor (0046) while its recipient is inactive, nor
          -- (0070) while it is a reminder that expired, was turned off, or
          -- whose email switch is off, nor (0072) one that waited too long.
          -- 0073 (AD-10, story 19.5): nor while its organization is suspended.
          and private.organization_live(c.organization_id)
          and public.member_active_on(c.recipient_member_id, public.organization_today(c.organization_id))
          and (
            c.code <> 'SHIFT_REMINDER'
            or (
              coalesce(now() < private.reminder_starts_at(c.operands), false)
              and not private.reminder_late(c.operands, c.created_at)
              and private.reminder_lead_on(c.organization_id, c.recipient_member_id, c.operands ->> 'lead')
              and (c.channel <> 'email' or private.reminder_email_on(c.recipient_member_id))
            )
          )
          and (
            c.channel <> 'email'
            or (
              not exists (
                select 1
                  from public.organizations org
                 where org.id = c.organization_id
                   and not org.email_notifications
              )
              and not exists (
                select 1
                  from public.notification_settings s
                 where s.organization_id = c.organization_id
                   and s.member_id = c.recipient_member_id
                   and not s.email
              )
            )
          )
          and (
            c.channel <> 'push'
            or exists (
              select 1
                from public.push_subscriptions s
               where s.organization_id = c.organization_id
                 and s.member_id = c.recipient_member_id
            )
          )
        order by c.created_at, c.id
        limit p_limit
        for update skip locked
     )
    returning o.id, o.organization_id, o.code, o.subject_id, o.recipient_member_id,
              o.channel, o.operands, o.attempts, o.claimed_at, o.created_at
  )
  select claimed.id, claimed.organization_id, claimed.code, claimed.subject_id,
         claimed.recipient_member_id, claimed.channel, claimed.operands, claimed.attempts,
         claimed.claimed_at,
         member.email, organization.locale, organization.timezone, organization.slug,
         organization.name,
         case when claimed.channel = 'push' then (
           select pg_catalog.jsonb_agg(
                    pg_catalog.jsonb_build_object(
                      'id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth,
                      'member_id', s.member_id
                    )
                    order by s.created_at, s.id
                  )
             from public.push_subscriptions s
            where s.organization_id = claimed.organization_id
              and s.member_id = claimed.recipient_member_id
         ) end,
         organization.personal
    from claimed
    join public.members member
      on member.organization_id = claimed.organization_id
     and member.id = claimed.recipient_member_id
    join public.organizations organization
      on organization.id = claimed.organization_id
   order by claimed.created_at, claimed.id;
end;
$$;

revoke execute on function public.claim_notifications(integer) from public;
revoke execute on function public.claim_notifications(integer) from anon;
revoke execute on function public.claim_notifications(integer) from authenticated;
grant execute on function public.claim_notifications(integer) to service_role;
