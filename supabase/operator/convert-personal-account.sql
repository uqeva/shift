-- convert-personal-account.sql — OPERATOR TASK, run by hand (story 22.1, AD-29, P-10).
--
-- Turns one personal account, named by its slug, into an organization:
-- `organizations.personal` becomes false and nothing else changes. Run it when
-- the person who holds a personal account gets in touch because their
-- workplace wants Smjenko for everyone (DEPLOY.md §7.7). From the commit on, the
-- database accepts a second member and teams there as in any organization;
-- the person stays its admin, and every row they entered stays theirs.
--
-- No session role may write the column, so this file is the only way from
-- true to false. Nothing turns an organization into a personal account. It
-- refuses an unknown slug and an organization that is already not personal,
-- and changes nothing then. 0061's trigger records the change as one entry of
-- the organization's history (*Osobni račun*). Run it over the tailnet with
-- the database password (DEPLOY.md §9.10):
--
--   PGOPTIONS="-c shift.organization_slug=<slug>" \
--     psql -v ON_ERROR_STOP=1 "<the stack's database URL>" -f supabase/operator/convert-personal-account.sql
--
-- A personal account's slug is generated (`o-` and twelve characters) and
-- shown nowhere in the product: DEPLOY.md §7.7 finds it from the address the
-- person wrote from. The notice names that address again, to check.
--
-- Locally: `PGOPTIONS="-c shift.organization_slug=<slug>" supabase db query --local -f <this file>`.
-- One `do $$ … $$;` statement, as `suspend-organization.sql` is, so
-- `supabase db query -f` runs it too. The slug arrives as a session setting
-- and is never interpolated into SQL text.

do $$
declare
  target_slug text := nullif(btrim(coalesce(current_setting('shift.organization_slug', true), '')), '');
  target_id   uuid;
  was         boolean;
  admin_address text;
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

  update public.organizations as o
     set personal = false
   where o.id = target_id;

  select m.email into admin_address
    from public.members as m
   where m.organization_id = target_id and m.role = 'admin'
   limit 1;

  raise notice 'personal account % (admin %) is now an organization', target_slug, admin_address;
end
$$;
