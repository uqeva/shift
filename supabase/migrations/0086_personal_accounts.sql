-- 0086_personal_accounts.sql
--
-- Forward-only. Once this file has been promoted past local it is never edited;
-- a correction is a new migration with a higher number.
--
-- Story 22.1 (AD-29, AD-23 as amended 2026-12-01; decisions P-1, P-2, P-6,
-- P-10): signing up makes a PERSONAL ACCOUNT, an ordinary organization of one
-- whose one member is its own admin. In order:
--
--   (i)   `organizations.personal boolean not null default false`. Every
--         existing organization reads false, the staging organizations founded
--         by signup before this migration included (P-2: nothing is converted
--         or deleted). NO column grant: `authenticated` holds no UPDATE on it
--         (0004 grants columns by name, never this one), `anon` meets no update
--         policy, and `service_role` is the secret key's trusted role (AD-17),
--         as for `founded_by` and `suspended`. Only `create_organization`
--         writes true and only `supabase/operator/convert-personal-account.sql`
--         writes false. Every member reads it through the organization
--         snapshot (table-level SELECT under 0004's policy). Recorded by 0061's
--         triggers as a field of the organization (*Osobni račun*), so the
--         operator's conversion leaves one history entry.
--   (ii)  `private.organization_is_personal(uuid)`: the one reader the
--         refusals use. A definer with `search_path = ''`, nobody's to call:
--         its caller is (iii)'s trigger function (NO RLS POLICY READS ITS OWN
--         TABLE: the refusal on `members` and `teams` reads `organizations`).
--   (iii) `private.refuse_write_into_personal_account()` and its two BEFORE
--         INSERT row triggers. In a personal organization, a `members` row is
--         refused unless it is the Founding Admin's, the one insert
--         `create_organization` names in `shift.founding_account` (D5, 0071),
--         and a `teams` row is refused always: P0001 `PERSONAL_ACCOUNT_SINGLE`
--         (message and detail). With no second member and no team, no loan,
--         team rotation, swap partner or floater can exist either. An
--         operator-provisioned organization (`personal` false) is untouched
--         (Q32). A request session that is not an active admin of the
--         organization is never told: the function refuses it in the insert
--         policy's own words (42501), so a stranger learns nothing about
--         whether an organization is personal. The triggers are also
--         named to fire after `members_refuse_write_by_stale_admin` (BEFORE
--         triggers fire by name). `admin-auth`'s `createUser` deletes the
--         account it created when the insert fails (its compensation).
--   (iv)  `public.create_organization`, replaced: the eight-argument form is
--         DROPPED and a five-argument form created, so PostgREST has one
--         candidate. Its name, the Kong route `rpc/create_organization` and its
--         limits, the GraphQL path guard, the caller lock, step 2's checks, the
--         input rules, the advisory lock, the attempt row, the three limits and
--         the Founding Admin's insert are 0071's, word for word where they are
--         kept. What changes (AD-23 as amended):
--           * it takes the person's name, the timezone, the leave year start
--             and the leave days, and no organization field;
--           * the organization's name is the trimmed person's name, its type
--             the constant `personal_type`, pinned to `hr.json`'s
--             `signup.setup.personalType` by `test/supabase-scaffold.test.ts`,
--             and `personal` is true, always: no self-service call can found an
--             organization that is not personal;
--           * the slug is generated under the lock, `o-` and twelve random
--             `[a-z0-9]`, tried at most twenty times and otherwise `TRY_LATER`;
--             no caller sends or sees it (an email identity signs in by
--             address, AD-12), so `SLUG_UNAVAILABLE` is never answered and the
--             answer carries no slug. A generated slug has a hyphen, so it is
--             never reserved; 0071's reserved-slug check stays for the
--             operator script.

-- ------------------------------------------------------------- (i) the flag

alter table public.organizations
  add column personal boolean not null default false;

-- --------------------------------------------------------- (ii) the predicate

create function private.organization_is_personal(p_organization uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select o.personal from public.organizations as o where o.id = p_organization),
    false
  );
$$;

revoke execute on function private.organization_is_personal(uuid) from public;
revoke execute on function private.organization_is_personal(uuid) from anon;
revoke execute on function private.organization_is_personal(uuid) from authenticated;
revoke execute on function private.organization_is_personal(uuid) from service_role;

-- ------------------------------------------------------- (iii) the refusals

create function private.refuse_write_into_personal_account() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.organization_is_personal(new.organization_id) then
    return new;
  end if;

  -- The Founding Admin: the one `members` insert `create_organization` names.
  -- Nested, so `new.auth_user_id` is only read on `members`.
  if tg_table_name = 'members' then
    if pg_catalog.current_setting('shift.founding_account', true) = new.auth_user_id::text then
      return new;
    end if;
  end if;

  -- A request session that is not an active admin of the organization is
  -- refused as the insert policy refuses it (42501, the policy's own words):
  -- `PERSONAL_ACCOUNT_SINGLE` would tell a stranger the organization is
  -- personal. Raised, never let through, so a definer that writes as such a
  -- session (`role` stays `authenticated` inside a definer, and row level
  -- security does not apply to it) cannot add a row either (review of 22.1).
  -- `teams` has no INSERT re-check of the caller (0035's is on UPDATE).
  if pg_catalog.current_setting('role') = 'authenticated'
     and not exists (
       select 1
         from public.current_member_access() as access
        where access.organization_id = new.organization_id
          and access.is_active
          and access.member_role = 'admin'
     )
  then
    raise exception using
      errcode = 'insufficient_privilege',
      message = pg_catalog.format('new row violates row-level security policy for table "%s"', tg_table_name);
  end if;

  raise exception using
    errcode = 'P0001',
    message = 'PERSONAL_ACCOUNT_SINGLE',
    detail = 'PERSONAL_ACCOUNT_SINGLE';
end;
$$;

-- Nothing calls it by hand; Postgres checks EXECUTE when a trigger is created,
-- not when it fires.
revoke execute on function private.refuse_write_into_personal_account() from public;
revoke execute on function private.refuse_write_into_personal_account() from anon;
revoke execute on function private.refuse_write_into_personal_account() from authenticated;
revoke execute on function private.refuse_write_into_personal_account() from service_role;

create trigger members_withheld_from_personal_account
  before insert on public.members
  for each row
  execute function private.refuse_write_into_personal_account();

create trigger teams_withheld_from_personal_account
  before insert on public.teams
  for each row
  execute function private.refuse_write_into_personal_account();

-- ------------------------------------------- (iv) create_organization, personal

drop function public.create_organization(text, text, text, text, integer, integer, text, integer);

create function public.create_organization(
  p_admin_name text,
  p_timezone text,
  p_leave_year_start_month integer,
  p_leave_year_start_day integer,
  p_admin_leave_allowance_days integer
) returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  -- The class `private.name_key` strips (0024), as the operator script trims
  -- (`test/supabase-scaffold.test.ts` holds the copies equal).
  white_space constant text := U&'\0009\000A\000B\000C\000D\001C\001D\001E\001F\0020\0085\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF';

  -- The one shipped locale (NFR-8), pinned to the SPA's resource file by
  -- `test/supabase-scaffold.test.ts`.
  shipped_locale constant text := 'hr';

  -- A personal account's type (AD-23 as amended), pinned to `hr.json`'s
  -- `signup.setup.personalType` by `test/supabase-scaffold.test.ts`.
  personal_type constant text := 'Osobni račun';

  -- AD-23 step 4: the two-argument advisory lock, under a namespace of its own.
  lock_namespace constant integer := 19003;
  lock_key constant integer := 1;

  -- 0036's name length, and the ceiling of `members.leave_allowance_days`.
  name_max_length constant integer := 100;
  allowance_max constant integer := 32767;

  -- D4: the one PostgREST path that may reach this function.
  own_path constant text := '/rpc/create_organization';

  caller        uuid := auth.uid();
  account       record;
  request_path  text := pg_catalog.current_setting('request.path', true);
  settings      private.signup_settings%rowtype;

  person_name   text;
  zone          text;

  recent_attempts       bigint;
  recent_organizations  bigint;

  violated      text;
  candidate     text;
  fresh_slug     text;
  alphabet      constant text := 'abcdefghijklmnopqrstuvwxyz0123456789';
  new_organization_id uuid;
begin
  -- D4 (0071): PostgREST's `rpc/graphql` would go around Kong's per-IP route.
  if request_path is not null and request_path <> '' and request_path <> own_path then
    raise exception using errcode = '42501', message = 'ORGANIZATION_NOT_CREATABLE';
  end if;

  -- 1. Lock the caller: AD-25's housekeeping takes the same row `for update
  --    skip locked`, so an account inside this call is never deleted.
  select u.id, u.email, u.email_confirmed_at, u.banned_until, u.deleted_at, u.raw_app_meta_data
    into account
    from auth.users as u
   where u.id = caller
     for update;
  if not found then
    raise exception using errcode = '42501', message = 'ORGANIZATION_NOT_CREATABLE';
  end if;

  -- 2. The caller's state, facts about the caller alone, one refusal.
  if account.email_confirmed_at is null
     or (account.banned_until is not null and account.banned_until > pg_catalog.now())
     or account.deleted_at is not null
     or private.address_kind(account.email) <> 'email'
     or coalesce(account.raw_app_meta_data ->> 'must_set_password', '') = 'true'
     or exists (select 1 from public.members as m where m.auth_user_id = caller)
  then
    raise exception using errcode = '42501', message = 'ORGANIZATION_NOT_CREATABLE';
  end if;

  -- 3. The input, before anything is counted: it reveals nothing about anyone
  --    else (D10). Trimmed as the operator script trims, kept as written. The
  --    details are 0071's names, so the SPA's mapping is unchanged.
  person_name := pg_catalog.btrim(coalesce(p_admin_name, ''), white_space);
  zone := pg_catalog.btrim(coalesce(p_timezone, ''), white_space);

  if private.name_key(person_name) = '' or pg_catalog.char_length(person_name) > name_max_length then
    raise exception using errcode = '22023', message = 'ORGANIZATION_INPUT_INVALID', detail = 'admin_name';
  end if;
  if p_leave_year_start_month is null or p_leave_year_start_month not between 1 and 12
     or p_leave_year_start_day is null or p_leave_year_start_day not between 1 and 28
  then
    raise exception using errcode = '22023', message = 'ORGANIZATION_INPUT_INVALID', detail = 'leave_year_start';
  end if;
  if p_admin_leave_allowance_days is null or p_admin_leave_allowance_days not between 0 and allowance_max then
    raise exception using errcode = '22023', message = 'ORGANIZATION_INPUT_INVALID', detail = 'admin_leave_allowance_days';
  end if;
  if not private.is_known_timezone(zone) then
    raise exception using errcode = '22023', message = 'ORGANIZATION_TIMEZONE_UNKNOWN';
  end if;

  -- 4. Serialize every founding, so the ceiling's count is exact.
  perform pg_catalog.pg_advisory_xact_lock(lock_namespace, lock_key);

  -- 5. The limits. The attempt row is written first and every limit is
  --    RETURNED, never raised, so the row commits with the answer.
  insert into private.organization_attempts (auth_user_id) values (caller);

  select s.* into settings from private.signup_settings as s where s.id;
  if not found or not settings.open then
    return pg_catalog.jsonb_build_object('code', 'TRY_LATER');
  end if;

  select pg_catalog.count(*) into recent_attempts
    from private.organization_attempts as a
   where a.auth_user_id = caller
     and a.attempted_at > pg_catalog.now() - interval '24 hours';
  if recent_attempts > settings.attempts_per_account then
    return pg_catalog.jsonb_build_object('code', 'TRY_LATER');
  end if;

  select pg_catalog.count(*) into recent_organizations
    from public.organizations as o
   where o.founded_by is not null
     and o.created_at > pg_catalog.now() - interval '24 hours';
  if recent_organizations >= settings.organizations_per_day then
    return pg_catalog.jsonb_build_object('code', 'TRY_LATER');
  end if;

  -- 6. The slug, generated under the lock: `o-` and twelve random
  --    `[a-z0-9]`, free when checked. Bounded: after twenty taken ones the
  --    answer is the neutral limit, and the attempt row stays.
  fresh_slug := null;
  for tries in 1..20 loop
    exit when fresh_slug is not null;
    candidate := 'o-';
    for i in 1..12 loop
      candidate := candidate || pg_catalog.substr(
        alphabet,
        1 + (pg_catalog.get_byte(extensions.gen_random_bytes(1), 0) % 36),
        1
      );
    end loop;
    if not exists (select 1 from public.organizations as o where o.slug = candidate) then
      fresh_slug := candidate;
    end if;
  end loop;
  if fresh_slug is null then
    return pg_catalog.jsonb_build_object('code', 'TRY_LATER');
  end if;

  -- 7. The write: the personal organization and its Founding Admin, in one
  --    block, so a founding race of one account with itself undoes both and
  --    keeps the attempt row.
  begin
    insert into public.organizations (
      slug, name, organization_type, timezone, locale,
      leave_year_start_month, leave_year_start_day, founded_by, personal
    ) values (
      fresh_slug, person_name, personal_type, zone, shipped_locale,
      p_leave_year_start_month::smallint, p_leave_year_start_day::smallint, caller, true
    )
    returning id into new_organization_id;

    -- The Founding Admin: the operator script's domain rows for its admin,
    -- with `email` from the account and the username AD-12 derives (0068's
    -- function). D5: the setting names this account for 0068's trigger and
    -- for (iii)'s, and is cleared once the row is in.
    perform pg_catalog.set_config('shift.founding_account', caller::text, true);
    insert into public.members (
      organization_id, auth_user_id, name, username, email, role, leave_allowance_days
    ) values (
      new_organization_id, caller, person_name, private.email_identity_username(account.email),
      account.email, 'admin', p_admin_leave_allowance_days::smallint
    );
    perform pg_catalog.set_config('shift.founding_account', '', true);
  exception
    when unique_violation then
      get stacked diagnostics violated = constraint_name;
      if violated = 'organizations_founded_by_key' then
        raise exception using errcode = '42501', message = 'ORGANIZATION_NOT_CREATABLE';
      end if;
      -- The operator's script takes no advisory lock, so its insert may take
      -- the slug found free above (review of 22.1): the neutral limit, and
      -- the attempt row stays.
      if violated = 'organizations_slug_key' then
        return pg_catalog.jsonb_build_object('code', 'TRY_LATER');
      end if;
      raise;
  end;

  -- 8. The answer. The SPA refreshes the session, and the hook stamps the claim.
  return pg_catalog.jsonb_build_object(
    'code', 'ORGANIZATION_CREATED',
    'organizationId', new_organization_id
  );
end;
$$;

-- `authenticated` alone. Supabase's defaults grant EXECUTE on a new `public`
-- function to each request role one by one, so each other one is revoked by
-- name.
revoke execute on function public.create_organization(text, text, integer, integer, integer) from public;
revoke execute on function public.create_organization(text, text, integer, integer, integer) from anon;
revoke execute on function public.create_organization(text, text, integer, integer, integer) from service_role;
grant execute on function public.create_organization(text, text, integer, integer, integer) to authenticated;
