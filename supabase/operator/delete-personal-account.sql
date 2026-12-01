-- delete-personal-account.sql — OPERATOR TASK, run by hand (story 22.6, AD-29, P-9).
--
-- Erases one personal account, named by its slug, when the person asks to be
-- deleted (DEPLOY.md §7.8, answered within a month). In ONE transaction it
-- deletes the organization, which cascades to every row it scopes (the member,
-- shift types, turnus, leave, holidays, feed tokens and every other row with
-- its `organization_id`), then the organization's change history (0061's
-- `audit_events`, which keeps no foreign key on purpose, AD-11), the person's
-- founding attempts (`private.organization_attempts`) and last the one auth
-- account (its identities and sessions cascade). Before it commits it counts
-- every table with an `organization_id` again and refuses if any row of the
-- organization is left, so a half erasure rolls back whole.
--
-- It refuses, changing nothing:
--   ORGANIZATION_SLUG_MISSING   no slug was given;
--   ORGANIZATION_UNKNOWN        no organization has that slug;
--   ORGANIZATION_NOT_PERSONAL   the organization is not a personal account (an
--                               operator-provisioned one, or one converted by
--                               `convert-personal-account.sql`): this script
--                               never deletes an organization of several people;
--   PERSONAL_ACCOUNT_NOT_SINGLE the account holds other than exactly one member,
--                               or its member's sign-in belongs elsewhere too;
--   ORGANIZATION_HAS_FILES      a Storage object is filed under the
--                               organization; remove it through the Storage
--                               API first (Storage refuses a direct delete).
--
-- Its notices give the slug, the address erased and the count of rows per
-- table, then the totals, for the reply to the person. Run it over the tailnet
-- with the database password (DEPLOY.md §9.10):
--
--   PGOPTIONS="-c shift.organization_slug=<slug>" \
--     psql -v ON_ERROR_STOP=1 "<the stack's database URL>" -f supabase/operator/delete-personal-account.sql
--
-- Locally: `PGOPTIONS="-c shift.organization_slug=<slug>" supabase db query --local -f <this file>`.
-- One `do $$ … $$;` statement, as `convert-personal-account.sql` is, so it is
-- one transaction under psql's autocommit and `supabase db query -f` runs it
-- too. The slug arrives as a session setting and is never interpolated into
-- SQL text; the only dynamic statements are counts over table names read from
-- the catalog, quoted with `%I`, with the organization's id bound as `$1`.

do $$
declare
  target_slug    text := nullif(btrim(coalesce(current_setting('shift.organization_slug', true), '')), '');
  target_id      uuid;
  was            boolean;
  person         uuid;
  person_address text;
  member_count   integer;
  elsewhere      integer;
  files          integer;
  scoped         record;
  counted        bigint;
  total          bigint := 0;
  history        bigint;
  attempts       bigint;
  accounts       bigint;
  left_over      bigint := 0;
begin
  if target_slug is null then
    raise exception using errcode = 'invalid_parameter_value', message = 'ORGANIZATION_SLUG_MISSING';
  end if;

  select o.id, o.personal
    into target_id, was
    from public.organizations as o
   where o.slug = target_slug
     for update;

  if target_id is null then
    raise exception using errcode = 'no_data_found', message = 'ORGANIZATION_UNKNOWN';
  end if;

  if not was then
    raise exception using errcode = 'invalid_parameter_value', message = 'ORGANIZATION_NOT_PERSONAL';
  end if;

  select count(*)::integer, min(m.auth_user_id::text)::uuid, min(m.email)
    into member_count, person, person_address
    from public.members as m
   where m.organization_id = target_id;

  if member_count <> 1 or person is null then
    raise exception using errcode = 'object_not_in_prerequisite_state', message = 'PERSONAL_ACCOUNT_NOT_SINGLE';
  end if;

  select count(*)::integer into elsewhere
    from public.members as m
   where m.auth_user_id = person and m.organization_id <> target_id;

  if elsewhere <> 0 then
    raise exception using errcode = 'object_not_in_prerequisite_state', message = 'PERSONAL_ACCOUNT_NOT_SINGLE';
  end if;

  select count(*)::integer into files
    from storage.objects as s
   where (storage.foldername(s.name))[1] = target_id::text;

  if files <> 0 then
    raise exception using errcode = 'object_not_in_prerequisite_state', message = 'ORGANIZATION_HAS_FILES';
  end if;

  -- What the organization holds, table by table, before anything goes.
  for scoped in
    select c.table_schema as schema_name, c.table_name
      from information_schema.columns as c
      join information_schema.tables as t
        on t.table_schema = c.table_schema and t.table_name = c.table_name
     where c.table_schema in ('public', 'private')
       and c.column_name = 'organization_id'
       and t.table_type = 'BASE TABLE'
     order by c.table_schema, c.table_name
  loop
    execute pg_catalog.format('select count(*) from %I.%I where organization_id = $1', scoped.schema_name, scoped.table_name)
      into counted
      using target_id;
    if counted > 0 then
      raise notice '  %.%: %', scoped.schema_name, scoped.table_name, counted;
      total := total + counted;
    end if;
  end loop;

  -- The organization, and through its cascade every row it scopes.
  delete from public.organizations as o where o.id = target_id;

  -- Its history, the cascade's own DELETE entries included.
  delete from public.audit_events as a where a.organization_id = target_id;
  get diagnostics history = row_count;

  -- The person's founding attempts (no foreign key, AD-23).
  delete from private.organization_attempts as p where p.auth_user_id = person;
  get diagnostics attempts = row_count;

  -- The one auth account; its identities and sessions cascade.
  delete from auth.users as u where u.id = person;
  get diagnostics accounts = row_count;

  -- Nothing of the organization may be left.
  for scoped in
    select c.table_schema as schema_name, c.table_name
      from information_schema.columns as c
      join information_schema.tables as t
        on t.table_schema = c.table_schema and t.table_name = c.table_name
     where c.table_schema in ('public', 'private')
       and c.column_name = 'organization_id'
       and t.table_type = 'BASE TABLE'
  loop
    execute pg_catalog.format('select count(*) from %I.%I where organization_id = $1', scoped.schema_name, scoped.table_name)
      into counted
      using target_id;
    left_over := left_over + counted;
  end loop;

  if left_over <> 0 or accounts <> 1 then
    raise exception using errcode = 'internal_error', message = 'ERASURE_INCOMPLETE';
  end if;

  raise notice 'personal account % (%) erased: % rows held, its history included; % history entries removed after the cascade; % attempts; % account',
    target_slug, person_address, total, history, attempts, accounts;
end
$$;
