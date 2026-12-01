import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Client } from 'pg';
import { describe, expect, it } from 'vitest';

import { FIXTURES, connect, inRolledBackTransaction, noDatabase, organizationId } from './database.ts';

/**
 * STORY 19.3 (AD-23, AD-10, AD-11; checklist B6, B7, D1–D7, E4): a verified
 * account founds its organization through `public.create_organization`
 * (0071), and the organization it founds is isolated as any other.
 *
 * STORY 22.1 (AD-29, AD-23 as amended; Q29, Q32; P-1, P-2, P-6, P-10): since
 * 0086 the definer takes five arguments and founds only a PERSONAL ACCOUNT
 * (`personal = true`, the person's name, the pinned type, a generated slug),
 * and the database refuses a second member and any team in one
 * (`PERSONAL_ACCOUNT_SINGLE`), until the operator converts it.
 *
 * DB-CONNECTING, and written UNRUN (the STRICT DATABASE RULE): CI's fresh
 * stack is its first run. Every case but the race runs in one rolled-back
 * transaction; the race commits on two connections and deletes what it made.
 * Every scene that writes `auth.users`, `signup_settings` or past a policy is
 * built as the OWNER, before the case's first `actAs`. Each expected code and
 * message is 0086's (or 0071's) own `raise` or constraint, or the operator
 * script's.
 */

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const PILOT = FIXTURES[0];
const OTHER = FIXTURES[1];

const SIGNATURE = 'public.create_organization(text, text, integer, integer, integer)';
const CALL = 'select public.create_organization($1, $2, $3, $4, $5) as answer';

/** 0086's type for a personal account, `hr.json`'s (the scaffold pins the two equal). */
const PERSONAL_TYPE = (
  JSON.parse(readFileSync(join(repoRoot, 'apps', 'web', 'src', 'lib', 'i18n', 'locales', 'hr.json'), 'utf8')) as {
    signup: { setup: { personalType: string } };
  }
).signup.setup.personalType;

const operatorScript = (name: string): string => readFileSync(join(repoRoot, 'supabase', 'operator', name), 'utf8');

/** The operator's conversion, as the owner, inside the case's transaction (DEPLOY.md §7.7). */
async function convert(client: Client, slug: string): Promise<void> {
  await client.query("select set_config('shift.organization_slug', $1, true)", [slug]);
  await client.query(operatorScript('convert-personal-account.sql'));
}

const TIMEZONES = JSON.parse(readFileSync(join(repoRoot, 'test', 'fixtures', 'known-timezones.json'), 'utf8')) as {
  accepted: string[];
  refused: string[];
};

interface Input {
  admin: string | null;
  timezone: string | null;
  month: number | null;
  day: number | null;
  allowance: number | null;
}

function input(overrides: Partial<Input> = {}): Input {
  return {
    admin: '  Ivana Horvat ',
    timezone: 'Europe/Zagreb',
    month: 1,
    day: 1,
    allowance: 20,
    ...overrides,
  };
}

function parameters(value: Input): unknown[] {
  return [value.admin, value.timezone, value.month, value.day, value.allowance];
}

/** A signup's account as the OWNER: confirmed by default, an email identity's address. */
async function account(
  client: Client,
  options: { address?: string; confirmed?: boolean; appMetadata?: Record<string, unknown>; bannedUntil?: string } = {},
): Promise<{ id: string; email: string }> {
  const id = randomUUID();
  const email = (options.address ?? 'Founder.<id>@Example.com').replace('<id>', id);
  await client.query(
    `insert into auth.users (
       instance_id, id, aud, role, email, email_confirmed_at, banned_until,
       raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
       confirmation_token, recovery_token, email_change, email_change_token_new
     ) values (
       '00000000-0000-0000-0000-000000000000', $1, 'authenticated', 'authenticated', $2,
       case when $3::boolean then now() end, $4::timestamptz, $5::jsonb, '{}'::jsonb,
       now(), now(), '', '', '', ''
     )`,
    [id, email, options.confirmed ?? true, options.bannedUntil ?? null, JSON.stringify(options.appMetadata ?? {})],
  );
  return { id, email };
}

/** The door open and the limits known, as the owner (rolled back with the case). */
async function door(client: Client, settings: { open?: boolean; perDay?: number; perAccount?: number } = {}): Promise<void> {
  await client.query(
    'update private.signup_settings set open = $1, organizations_per_day = $2, attempts_per_account = $3 where id',
    [settings.open ?? true, settings.perDay ?? 1000, settings.perAccount ?? 1000],
  );
}

/**
 * Become the claimless account, as PostgREST would make it: `set local role
 * authenticated` with the claims (review of 19.3: so 0035's stale-admin
 * re-check, which fires only for `authenticated` at depth 1, runs exactly as
 * through PostgREST). No `request.path`: a direct call.
 */
async function actAs(client: Client, authUserId: string, claims: Record<string, unknown> = {}): Promise<void> {
  await client.query('select set_config($1, $2, true)', [
    'request.jwt.claims',
    JSON.stringify({ sub: authUserId, role: 'authenticated', ...claims }),
  ]);
  await client.query('set local role authenticated');
}

async function actAsOwner(client: Client): Promise<void> {
  await client.query('reset role');
}

type Answer = { answer: Record<string, unknown> } | { code: string; message: string; detail: string | undefined };

async function create(client: Client, value: Input): Promise<Answer> {
  await client.query('savepoint attempt');
  try {
    const { rows } = await client.query<{ answer: Record<string, unknown> }>(CALL, parameters(value));
    await client.query('release savepoint attempt');
    return { answer: rows[0]?.answer ?? {} };
  } catch (cause) {
    await client.query('rollback to savepoint attempt');
    const { code, message, detail } = cause as { code?: string; message?: string; detail?: string };
    return { code: code ?? '', message: message ?? '', detail };
  }
}

async function attempts(client: Client, authUserId: string): Promise<number> {
  const { rows } = await client.query<{ n: number }>(
    'select count(*)::int as n from private.organization_attempts where auth_user_id = $1',
    [authUserId],
  );
  return rows[0]?.n ?? 0;
}

const NOT_CREATABLE = { code: '42501', message: 'ORGANIZATION_NOT_CREATABLE', detail: undefined };

describe('create_organization: who may call it (D1, D2)', () => {
  it.skipIf(noDatabase)('takes no id or address, runs as the owner with an empty search path, and is authenticated’s alone', async () => {
    const client = await connect();
    try {
      const { rows } = await client.query<{
        names: string[];
        definer: boolean;
        config: string[] | null;
        anon: boolean;
        authenticated: boolean;
        service: boolean;
        public: boolean;
      }>(
        `select p.proargnames as names, p.prosecdef as definer, p.proconfig as config,
                has_function_privilege('anon', p.oid, 'execute') as anon,
                has_function_privilege('authenticated', p.oid, 'execute') as authenticated,
                has_function_privilege('service_role', p.oid, 'execute') as service,
                exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                         where a.grantee = 0 and a.privilege_type = 'EXECUTE') as public
           from pg_proc p where p.oid = $1::regprocedure`,
        [SIGNATURE],
      );
      expect(rows[0]?.names).toEqual([
        'p_admin_name',
        'p_timezone',
        'p_leave_year_start_month',
        'p_leave_year_start_day',
        'p_admin_leave_allowance_days',
      ]);
      // Story 22.1: the eight-argument form is gone, so PostgREST has one candidate.
      const { rows: forms } = await client.query<{ n: number }>(
        "select count(*)::int as n from pg_proc where proname = 'create_organization' and pronamespace = 'public'::regnamespace",
      );
      expect(forms[0]?.n).toBe(1);
      expect(rows[0]?.definer).toBe(true);
      expect(rows[0]?.config).toContain('search_path=""');
      expect(rows[0]).toMatchObject({ anon: false, authenticated: true, service: false, public: false });

      // B7 and E4: nothing new for anon, nothing on the attempts, and no session writes founded_by.
      const { rows: privileges } = await client.query<{ role: string; privileged: boolean }>(
        `select r as role,
                has_table_privilege(r, 'private.organization_attempts', 'select')
             or has_table_privilege(r, 'private.organization_attempts', 'insert')
             or has_table_privilege(r, 'private.organization_attempts', 'update')
             or has_table_privilege(r, 'private.organization_attempts', 'delete') as privileged
           from unnest(array['anon', 'authenticated', 'service_role']) as r`,
      );
      expect(privileges.filter((row) => row.privileged)).toEqual([]);
      // E4: `authenticated` holds no UPDATE on founded_by (0004's column grants).
      // `anon` keeps the default table grant and meets no update policy;
      // `service_role` is the secret key's trusted role (AD-17).
      const { rows: founded } = await client.query<{ writable: boolean }>(
        "select has_column_privilege('authenticated', 'public.organizations', 'founded_by', 'update') as writable",
      );
      expect(founded[0]?.writable).toBe(false);
      // Story 22.1 (AD-29): nor on `personal`; only the definer and the operator write it.
      // (INSERT stays the table-level default, refused by row level security:
      // `organizations` has no insert policy.)
      const { rows: personal } = await client.query<{ writable: boolean; policies: number }>(
        `select has_column_privilege('authenticated', 'public.organizations', 'personal', 'update') as writable,
                (select count(*)::int from pg_policies
                  where schemaname = 'public' and tablename = 'organizations' and cmd in ('INSERT', 'ALL')) as policies`,
      );
      expect(personal[0]).toEqual({ writable: false, policies: 0 });
      for (const name of [
        'is_known_timezone(text)',
        'forget_password_on_confirmation()',
        'organization_is_personal(uuid)',
        'refuse_write_into_personal_account()',
      ]) {
        const { rows: grants } = await client.query<{ any: boolean }>(
          `select has_function_privilege('anon', $1::regprocedure, 'execute')
               or has_function_privilege('authenticated', $1::regprocedure, 'execute')
               or has_function_privilege('service_role', $1::regprocedure, 'execute') as any`,
          [`private.${name}`],
        );
        expect(grants[0]?.any, name).toBe(false);
      }
    } finally {
      await client.end();
    }
  });

  it.skipIf(noDatabase)('refuses every caller it may not serve with one code, and counts none of them', async () => {
    await inRolledBackTransaction(async (client) => {
      await door(client);
      const pilot = await organizationId(client, PILOT.slug);
      const unconfirmed = await account(client, { confirmed: false });
      const username = await account(client, { address: `ivan.<id>@${PILOT.slug}.shift.invalid` });
      const flagged = await account(client, { appMetadata: { must_set_password: true } });
      const banned = await account(client, { bannedUntil: '2999-01-01T00:00:00Z' });
      const member = await account(client);
      await client.query("select set_config('shift.founding_account', $1, true)", [member.id]);
      await client.query(
        `insert into public.members (organization_id, auth_user_id, name, username, email, role, leave_allowance_days)
         values ($1, $2, 'Već član', private.email_identity_username($3), $3, 'member_role', 20)`,
        [pilot, member.id, member.email],
      );
      await client.query("select set_config('shift.founding_account', '', true)");

      for (const caller of [unconfirmed, username, flagged, banned, member]) {
        await actAs(client, caller.id);
        expect(await create(client, input()), caller.email).toEqual(NOT_CREATABLE);
        await actAsOwner(client);
        expect(await attempts(client, caller.id), `${caller.email} was counted`).toBe(0);
      }

      // No account at all, and nothing counted for it.
      const nobody = randomUUID();
      await actAs(client, nobody);
      expect(await create(client, input())).toEqual(NOT_CREATABLE);
      await actAsOwner(client);
      expect(await attempts(client, nobody)).toBe(0);
    });
  });

  it.skipIf(noDatabase)('refuses through rpc/graphql, and passes its own route (D4)', async () => {
    await inRolledBackTransaction(async (client) => {
      await door(client);
      const founder = await account(client);
      await actAs(client, founder.id);
      await client.query("select set_config('request.path', '/rpc/graphql', true)");
      expect(await create(client, input())).toEqual(NOT_CREATABLE);
      await client.query("select set_config('request.path', '/rpc/create_organization', true)");
      const answer = await create(client, input());
      expect('answer' in answer && answer.answer['code']).toBe('ORGANIZATION_CREATED');
    });
  });
});

describe('create_organization: the input (D10), refused before anything is counted', () => {
  it.skipIf(noDatabase).each([
    { field: 'admin_name', overrides: { admin: ' \t ' } },
    { field: 'admin_name', overrides: { admin: 'a'.repeat(101) } },
    { field: 'admin_name', overrides: { admin: '' } },
    { field: 'admin_name', overrides: { admin: null } },
    { field: 'leave_year_start', overrides: { day: 29 } },
    { field: 'leave_year_start', overrides: { month: null } },
    { field: 'admin_leave_allowance_days', overrides: { allowance: -1 } },
    { field: 'admin_leave_allowance_days', overrides: { allowance: 40000 } },
    { field: 'admin_leave_allowance_days', overrides: { allowance: null } },
  ] as { field: string; overrides: Partial<Input> }[])('refuses $field ($overrides)', async ({ field, overrides }) => {
    await inRolledBackTransaction(async (client) => {
      await door(client);
      const founder = await account(client);
      await actAs(client, founder.id);
      expect(await create(client, input(overrides))).toEqual({ code: '22023', message: 'ORGANIZATION_INPUT_INVALID', detail: field });
      await actAsOwner(client);
      expect(await attempts(client, founder.id)).toBe(0);
    });
  });

  it.skipIf(noDatabase)('refuses a timezone private.is_known_timezone refuses, and agrees with the parity vector', async () => {
    await inRolledBackTransaction(async (client) => {
      for (const zone of TIMEZONES.accepted) {
        const { rows } = await client.query<{ known: boolean }>('select private.is_known_timezone($1) as known', [zone]);
        expect(rows[0]?.known, zone).toBe(true);
      }
      for (const zone of TIMEZONES.refused) {
        const { rows } = await client.query<{ known: boolean }>('select private.is_known_timezone($1) as known', [zone]);
        expect(rows[0]?.known, JSON.stringify(zone)).toBe(false);
      }

      await door(client);
      const founder = await account(client);
      await actAs(client, founder.id);
      expect(await create(client, input({ timezone: 'UTC' }))).toEqual({
        code: '22023',
        message: 'ORGANIZATION_TIMEZONE_UNKNOWN',
        detail: undefined,
      });
    });
  });
});

describe('create_organization: the limits are returned, and their attempt commits (D4 of the checklist)', () => {
  it.skipIf(noDatabase)('answers TRY_LATER for a shut door, and writes the attempt', async () => {
    await inRolledBackTransaction(async (client) => {
      await door(client, { open: false });
      const founder = await account(client);
      await actAs(client, founder.id);
      expect(await create(client, input())).toEqual({ answer: { code: 'TRY_LATER' } });
      await actAsOwner(client);
      expect(await attempts(client, founder.id)).toBe(1);
    });
  });

  it.skipIf(noDatabase)('answers TRY_LATER past the account’s attempts, and at the 24-hour ceiling', async () => {
    await inRolledBackTransaction(async (client) => {
      // The first attempt meets a shut door (counted); with the door open the
      // second is over the account's limit of one.
      await door(client, { open: false, perAccount: 1 });
      const founder = await account(client);
      await actAs(client, founder.id);
      expect(await create(client, input())).toEqual({ answer: { code: 'TRY_LATER' } });
      await actAsOwner(client);
      await door(client, { perAccount: 1 });
      await actAs(client, founder.id);
      expect(await create(client, input())).toEqual({ answer: { code: 'TRY_LATER' } });
      await actAsOwner(client);
      expect(await attempts(client, founder.id)).toBe(2);

      await door(client, { perDay: 1 });
      const first = await account(client);
      const second = await account(client);
      await actAs(client, first.id);
      expect(await create(client, input())).toMatchObject({ answer: { code: 'ORGANIZATION_CREATED' } });
      await actAsOwner(client);
      await actAs(client, second.id);
      expect(await create(client, input())).toEqual({ answer: { code: 'TRY_LATER' } });
    });
  });
});

describe('create_organization: the slug is generated, and no caller sends or sees it (story 22.1, AD-23 as amended)', () => {
  it.skipIf(noDatabase)('writes `o-` and twelve of [a-z0-9], answers no slug, and never SLUG_UNAVAILABLE', async () => {
    await inRolledBackTransaction(async (client) => {
      await door(client);
      const first = await account(client);
      const second = await account(client);
      await actAs(client, first.id);
      const one = await create(client, input());
      await actAsOwner(client);
      await actAs(client, second.id);
      const two = await create(client, input());
      await actAsOwner(client);

      for (const answer of [one, two]) {
        expect('answer' in answer ? Object.keys(answer.answer).sort() : []).toEqual(['code', 'organizationId']);
        expect(answer).toMatchObject({ answer: { code: 'ORGANIZATION_CREATED' } });
      }
      const { rows } = await client.query<{ slug: string }>(
        'select slug from public.organizations where founded_by = any($1::uuid[]) order by slug',
        [[first.id, second.id]],
      );
      expect(rows).toHaveLength(2);
      for (const { slug } of rows) expect(slug).toMatch(/^o-[a-z0-9]{12}$/);
      // Two people with one name found two accounts.
      expect(rows[0]?.slug).not.toBe(rows[1]?.slug);

      // The reserved slugs still cannot be provisioned (0071's check, kept for the operator).
      await client.query('savepoint reserved');
      await expect(
        client.query(
          `insert into public.organizations (slug, name, organization_type, timezone, locale, leave_year_start_month, leave_year_start_day)
           values ('www', 'X', 'Y', 'Europe/Zagreb', 'hr', 1, 1)`,
        ),
      ).rejects.toMatchObject({ code: '23514', constraint: 'organizations_slug_not_reserved' });
      await client.query('rollback to savepoint reserved');
    });
  });
});

describe('create_organization: the organization it founds (D5 of the checklist, AD-11)', () => {
  it.skipIf(noDatabase)('writes the organization and its Founding Admin, and nothing beyond annual leave', async () => {
    await inRolledBackTransaction(async (client) => {
      await door(client);
      const founder = await account(client);
      const value = input();
      await actAs(client, founder.id);
      const created = await create(client, value);
      expect(created).toMatchObject({ answer: { code: 'ORGANIZATION_CREATED' } });
      const organization = 'answer' in created ? String(created.answer['organizationId']) : '';
      // A second call: the account has its row now.
      expect(await create(client, input())).toEqual(NOT_CREATABLE);
      await actAsOwner(client);

      const { rows: org } = await client.query<Record<string, unknown>>(
        `select slug, name, organization_type, timezone, locale, leave_year_start_month, leave_year_start_day,
                founded_by::text, personal, short_name, description, address, contact_email
           from public.organizations where id = $1`,
        [organization],
      );
      // Story 22.1: a personal account, named after the person, with 0086's type.
      expect(org[0]).toEqual({
        slug: expect.stringMatching(/^o-[a-z0-9]{12}$/) as unknown,
        name: 'Ivana Horvat',
        organization_type: PERSONAL_TYPE,
        timezone: 'Europe/Zagreb',
        locale: 'hr',
        leave_year_start_month: 1,
        leave_year_start_day: 1,
        founded_by: founder.id,
        personal: true,
        short_name: null,
        description: null,
        address: null,
        contact_email: null,
      });
      const { rows: members } = await client.query<Record<string, unknown>>(
        'select auth_user_id::text, name, username, email, role, leave_allowance_days from public.members where organization_id = $1',
        [organization],
      );
      expect(members).toEqual([
        {
          auth_user_id: founder.id,
          name: 'Ivana Horvat',
          username: `founder.${founder.id}`,
          email: founder.email,
          role: 'admin',
          leave_allowance_days: 20,
        },
      ]);
      const { rows: counts } = await client.query<Record<string, number>>(
        `select (select count(*)::int from public.absence_types where organization_id = $1) as absence_types,
                (select count(*)::int from public.teams where organization_id = $1) as teams,
                (select count(*)::int from public.shift_types where organization_id = $1) as shift_types,
                (select count(*)::int from public.hour_bands where organization_id = $1) as hour_bands,
                (select count(*)::int from public.rotation_patterns where organization_id = $1) as rotation_patterns`,
        [organization],
      );
      expect(counts[0]).toEqual({ absence_types: 1, teams: 0, shift_types: 0, hour_bands: 0, rotation_patterns: 0 });

      // AD-11: both inserts recorded with the founding account as actor.
      const { rows: events } = await client.query<{ table_name: string; actor: string }>(
        `select table_name, actor::text from public.audit_events
          where organization_id = $1 and operation = 'INSERT' and table_name in ('organizations', 'members')
          order by table_name`,
        [organization],
      );
      expect(events).toEqual([
        { table_name: 'members', actor: founder.id },
        { table_name: 'organizations', actor: founder.id },
      ]);

      // The epic AC: the access token hook, called as GoTrue calls it on the
      // refresh, stamps the organization claim for the account just founded.
      const { rows: minted } = await client.query<{ claims: Record<string, unknown> }>(
        `select public.custom_access_token_hook(
                  jsonb_build_object('user_id', $1::text, 'claims', jsonb_build_object('role', 'authenticated'))
                ) -> 'claims' as claims`,
        [founder.id],
      );
      expect(minted[0]?.claims).toEqual({ role: 'authenticated', organization_id: organization });
    });
  });

  it.skipIf(noDatabase)('isolates the founded organization from the pilot, both ways, over every table with an organization', async () => {
    await inRolledBackTransaction(async (client) => {
      await door(client);
      const pilot = await organizationId(client, PILOT.slug);
      const founder = await account(client);
      await actAs(client, founder.id);
      const created = await create(client, input());
      const organization = 'answer' in created ? String(created.answer['organizationId']) : '';
      await actAsOwner(client);
      expect(organization).not.toBe('');

      const { rows: tables } = await client.query<{ name: string }>(
        `select c.table_name as name from information_schema.columns c
           join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
          where c.table_schema = 'public' and c.column_name = 'organization_id'
          order by c.table_name`,
      );
      expect(tables.length).toBeGreaterThanOrEqual(25);
      const { rows: admins } = await client.query<{ auth_user_id: string }>(
        "select auth_user_id::text from public.members where organization_id = $1 and username = $2",
        [pilot, PILOT.admin],
      );
      const pilotAdmin = admins[0]?.auth_user_id ?? '';

      for (const [subject, own, other] of [
        [founder.id, organization, pilot],
        [pilotAdmin, pilot, organization],
      ] as const) {
        await actAs(client, subject, { organization_id: own });
        for (const { name } of tables) {
          await client.query('savepoint read');
          try {
            const { rows } = await client.query<{ n: number }>(
              `select count(*)::int as n from public.${name} where organization_id = $1`,
              [other],
            );
            expect(rows[0]?.n, `${subject === founder.id ? 'the founder' : 'the pilot admin'} read ${name} of the other`).toBe(0);
            await client.query('release savepoint read');
          } catch (cause) {
            await client.query('rollback to savepoint read');
            // A refusal reads nothing; anything but a privilege refusal is a fault.
            if ((cause as { code?: string }).code !== '42501') throw cause;
          }
        }
        await actAsOwner(client);
      }
      // The founder reads its own organization, so the zeros above mean something.
      await actAs(client, founder.id, { organization_id: organization });
      const { rows: own } = await client.query<{ n: number }>('select count(*)::int as n from public.members');
      expect(own[0]?.n).toBe(1);
      await actAsOwner(client);
      expect(OTHER?.slug).toBeDefined();
    });
  });
});

describe('the onboarding card’s one stored fact (0074, story 19.4, AD-24)', () => {
  it.skipIf(noDatabase)('founds an organization not dismissed, and lets its Founding Admin dismiss it and nothing else', async () => {
    await inRolledBackTransaction(async (client) => {
      await door(client);
      const founder = await account(client);
      await actAs(client, founder.id);
      const created = await create(client, input());
      const organization = 'answer' in created ? String(created.answer['organizationId']) : '';
      await actAsOwner(client);
      expect(organization).not.toBe('');

      const dismissed = async (): Promise<unknown> =>
        (
          await client.query<{ onboarding_dismissed: boolean }>(
            'select onboarding_dismissed from public.organizations where id = $1',
            [organization],
          )
        ).rows[0]?.onboarding_dismissed;
      // AD-24: the default; every step's progress is derived, nothing else is stored.
      expect(await dismissed()).toBe(false);

      // The Founding Admin, as the refreshed session: the dismissal lands.
      await actAs(client, founder.id, { organization_id: organization });
      const { rowCount } = await client.query('update public.organizations set onboarding_dismissed = true where id = $1', [
        organization,
      ]);
      expect(rowCount).toBe(1);
      // `founded_by` has no column grant (E4): refused outright.
      await client.query('savepoint founded');
      const refused = await client
        .query('update public.organizations set founded_by = $1 where id = $2', [randomUUID(), organization])
        .then(
          () => null,
          (cause: { code?: string }) => cause.code ?? '',
        );
      await client.query('rollback to savepoint founded');
      expect(refused).toBe('42501');
      await actAsOwner(client);
      expect(await dismissed()).toBe(true);

      // 0061 records it as a field of the organization, with the admin as actor.
      const { rows: events } = await client.query<{ actor: string; changed: boolean }>(
        `select actor::text, (new_row ->> 'onboarding_dismissed') = 'true' as changed from public.audit_events
          where organization_id = $1 and table_name = 'organizations' and operation = 'UPDATE'`,
        [organization],
      );
      expect(events).toEqual([{ actor: founder.id, changed: true }]);
    });
  });
});

describe('the onboarding dismissal is its own admin’s alone (0074, story 19.4 review 1)', () => {
  it.skipIf(noDatabase)('refuses a member of the organization and another organization’s admin, writing nothing', async () => {
    await inRolledBackTransaction(async (client) => {
      // EVERY SCENE AS THE OWNER, before the first `actAs`.
      await door(client);
      const pilot = await organizationId(client, PILOT.slug);
      const founder = await account(client);
      await actAs(client, founder.id);
      const created = await create(client, input());
      const organization = 'answer' in created ? String(created.answer['organizationId']) : '';
      await actAsOwner(client);
      expect(organization).not.toBe('');

      // A member-role colleague of the founded organization, inserted as the
      // owner the way `create_organization` names an email identity's account.
      // Story 22.1: a personal account holds one person, so the operator
      // converts it first (DEPLOY.md §7.7).
      const { rows: slugs } = await client.query<{ slug: string }>('select slug from public.organizations where id = $1', [
        organization,
      ]);
      await convert(client, slugs[0]?.slug ?? '');
      const colleague = await account(client);
      await client.query("select set_config('shift.founding_account', $1, true)", [colleague.id]);
      await client.query(
        `insert into public.members (organization_id, auth_user_id, name, username, email, role, leave_allowance_days)
         values ($1, $2, 'Kolegica', private.email_identity_username($3), $3, 'member_role', 20)`,
        [organization, colleague.id, colleague.email],
      );
      await client.query("select set_config('shift.founding_account', '', true)");
      const { rows: admins } = await client.query<{ auth_user_id: string }>(
        'select auth_user_id::text from public.members where organization_id = $1 and username = $2',
        [pilot, PILOT.admin],
      );
      const pilotAdmin = admins[0]?.auth_user_id ?? '';
      expect(pilotAdmin).not.toBe('');

      for (const [subject, claim] of [
        [colleague.id, organization],
        [pilotAdmin, pilot],
      ] as const) {
        await actAs(client, subject, { organization_id: claim });
        // The policy matches no row: zero rows, no error (0004).
        const { rowCount } = await client.query(
          'update public.organizations set onboarding_dismissed = true where id = $1',
          [organization],
        );
        expect(rowCount, subject).toBe(0);
        await actAsOwner(client);
      }

      const { rows } = await client.query<{ onboarding_dismissed: boolean }>(
        'select onboarding_dismissed from public.organizations where id = $1',
        [organization],
      );
      expect(rows[0]?.onboarding_dismissed).toBe(false);
    });
  });
});

describe('a personal account holds one person (0086, story 22.1, AD-29, Q32)', () => {
  /** The case's personal account, founded as the definer founds it; its id, slug and founder. */
  async function personalAccount(client: Client): Promise<{ id: string; slug: string; founder: string }> {
    await door(client);
    const founder = await account(client);
    await actAs(client, founder.id);
    const created = await create(client, input());
    await actAsOwner(client);
    const id = 'answer' in created ? String(created.answer['organizationId']) : '';
    const { rows } = await client.query<{ slug: string }>('select slug from public.organizations where id = $1', [id]);
    return { id, slug: rows[0]?.slug ?? '', founder: founder.id };
  }

  async function refusal(client: Client, sql: string, values: unknown[]): Promise<{ code: string; message: string; detail?: string } | null> {
    await client.query('savepoint write');
    try {
      await client.query(sql, values);
      await client.query('release savepoint write');
      return null;
    } catch (cause) {
      await client.query('rollback to savepoint write');
      const { code, message, detail } = cause as { code?: string; message?: string; detail?: string };
      return { code: code ?? '', message: message ?? '', ...(detail === undefined ? {} : { detail }) };
    }
  }

  const SINGLE = { code: 'P0001', message: 'PERSONAL_ACCOUNT_SINGLE', detail: 'PERSONAL_ACCOUNT_SINGLE' };
  const MEMBER_INSERT = `insert into public.members (organization_id, auth_user_id, name, username, role, leave_allowance_days)
                         values ($1, $2, 'Druga osoba', $3, 'member_role', 20)`;
  // As `authenticated`: 0009 grants INSERT on these two columns only, and
  // `created_by` defaults to `auth.uid()`. The owner names `created_by` (no uid).
  const TEAM_INSERT = 'insert into public.teams (organization_id, name) values ($1, $2)';
  const OWNER_TEAM_INSERT = 'insert into public.teams (organization_id, name, created_by) values ($1, $2, $3)';
  const NOT_ALLOWED = { code: '42501', message: 'new row violates row-level security policy for table "teams"' };

  it.skipIf(noDatabase)('reads every existing organization as not personal: the migration converted nothing (P-2)', async () => {
    const client = await connect();
    try {
      for (const fixture of FIXTURES) {
        const { rows } = await client.query<{ personal: boolean }>('select personal from public.organizations where slug = $1', [
          fixture.slug,
        ]);
        expect(rows[0]?.personal, fixture.slug).toBe(false);
      }
    } finally {
      await client.end();
    }
  });

  it.skipIf(noDatabase)('refuses its own admin a second member and a team, with one code', async () => {
    await inRolledBackTransaction(async (client) => {
      // EVERY SCENE AS THE OWNER, before the first `actAs`.
      const personal = await personalAccount(client);
      const other = await account(client, { address: `druga.<id>@${personal.slug}.shift.invalid` });

      await actAs(client, personal.founder, { organization_id: personal.id });
      expect(await refusal(client, MEMBER_INSERT, [personal.id, other.id, `druga.${other.id}`])).toEqual(SINGLE);
      expect(await refusal(client, TEAM_INSERT, [personal.id, 'Tim A'])).toEqual(SINGLE);
      await actAsOwner(client);

      const { rows } = await client.query<{ members: number; teams: number }>(
        `select (select count(*)::int from public.members where organization_id = $1) as members,
                (select count(*)::int from public.teams where organization_id = $1) as teams`,
        [personal.id],
      );
      expect(rows[0]).toEqual({ members: 1, teams: 0 });
    });
  });

  it.skipIf(noDatabase)('refuses the owner too, and a member insert under another account’s founding setting', async () => {
    await inRolledBackTransaction(async (client) => {
      const personal = await personalAccount(client);
      const other = await account(client, { address: `druga.<id>@${personal.slug}.shift.invalid` });

      // Past every policy: the trigger is the rule.
      expect(await refusal(client, MEMBER_INSERT, [personal.id, other.id, `druga.${other.id}`])).toEqual(SINGLE);
      expect(await refusal(client, OWNER_TEAM_INSERT, [personal.id, 'Tim A', personal.founder])).toEqual(SINGLE);
      // The founding setting names the row's own account only; another's does not pass.
      await client.query("select set_config('shift.founding_account', $1, true)", [personal.founder]);
      expect(await refusal(client, MEMBER_INSERT, [personal.id, other.id, `druga.${other.id}`])).toEqual(SINGLE);
      await client.query("select set_config('shift.founding_account', '', true)");
    });
  });

  it.skipIf(noDatabase)('refuses a stranger in the insert policy’s words, so it learns nothing about the account', async () => {
    await inRolledBackTransaction(async (client) => {
      const personal = await personalAccount(client);
      const pilot = await organizationId(client, PILOT.slug);
      const { rows: admins } = await client.query<{ auth_user_id: string }>(
        'select auth_user_id::text from public.members where organization_id = $1 and username = $2',
        [pilot, PILOT.admin],
      );
      const pilotAdmin = admins[0]?.auth_user_id ?? '';
      expect(pilotAdmin).not.toBe('');
      const other = await account(client, { address: `druga.<id>@${personal.slug}.shift.invalid` });
      // The same team insert into another tenant's operator organization: the policy's own refusal.
      const { rows: others } = await client.query<{ id: string }>('select id::text from public.organizations where slug = $1', [
        OTHER?.slug ?? '',
      ]);

      await actAs(client, pilotAdmin, { organization_id: pilot });
      const team = await refusal(client, TEAM_INSERT, [personal.id, 'Tim A']);
      const control = await refusal(client, TEAM_INSERT, [others[0]?.id ?? '', 'Tim A']);
      const member = await refusal(client, MEMBER_INSERT, [personal.id, other.id, `druga.${other.id}`]);
      await actAsOwner(client);
      // The personal account and an organization answer alike.
      expect(team).toEqual(NOT_ALLOWED);
      expect(control).toEqual(NOT_ALLOWED);
      expect(member?.code).toBe('42501');
      expect(member?.message).not.toContain('PERSONAL_ACCOUNT_SINGLE');
    });
  });

  it.skipIf(noDatabase)('leaves an operator-provisioned organization’s writes as they were (Q32)', async () => {
    await inRolledBackTransaction(async (client) => {
      const pilot = await organizationId(client, PILOT.slug);
      const { rows: admins } = await client.query<{ auth_user_id: string }>(
        'select auth_user_id::text from public.members where organization_id = $1 and username = $2',
        [pilot, PILOT.admin],
      );
      const pilotAdmin = admins[0]?.auth_user_id ?? '';
      const other = await account(client, { address: `nova.<id>@${PILOT.slug}.shift.invalid` });

      await actAs(client, pilotAdmin, { organization_id: pilot });
      expect(await refusal(client, TEAM_INSERT, [pilot, `Tim ${randomUUID().slice(0, 6)}`])).toBeNull();
      expect(await refusal(client, MEMBER_INSERT, [pilot, other.id, `nova.${other.id}`])).toBeNull();
      await actAsOwner(client);
    });
  });

  it.skipIf(noDatabase)('converts by slug once, in one history entry, and then behaves as any organization (P-10)', async () => {
    await inRolledBackTransaction(async (client) => {
      const personal = await personalAccount(client);

      await convert(client, personal.slug);
      const { rows } = await client.query<{ personal: boolean }>('select personal from public.organizations where id = $1', [
        personal.id,
      ]);
      expect(rows[0]?.personal).toBe(false);
      // 0061 records it: one UPDATE of the organization, naming the flag.
      const { rows: events } = await client.query<{ was: string | null; now: string | null }>(
        `select old_row ->> 'personal' as was, new_row ->> 'personal' as now from public.audit_events
          where organization_id = $1 and table_name = 'organizations' and operation = 'UPDATE'`,
        [personal.id],
      );
      expect(events).toEqual([{ was: 'true', now: 'false' }]);

      // Refused again: it is no longer personal. And an unknown slug.
      await client.query('savepoint again');
      await expect(convert(client, personal.slug)).rejects.toMatchObject({ code: '22023', message: 'ORGANIZATION_NOT_PERSONAL' });
      await client.query('rollback to savepoint again');
      await client.query('savepoint unknown');
      await expect(convert(client, `nema-${randomUUID().slice(0, 8)}`)).rejects.toMatchObject({
        code: 'P0002',
        message: 'ORGANIZATION_UNKNOWN',
      });
      await client.query('rollback to savepoint unknown');
      await client.query('savepoint operator');
      await expect(convert(client, PILOT.slug)).rejects.toMatchObject({ message: 'ORGANIZATION_NOT_PERSONAL' });
      await client.query('rollback to savepoint operator');

      // Its admin may now add a team, as in any organization.
      await actAs(client, personal.founder, { organization_id: personal.id });
      expect(await refusal(client, TEAM_INSERT, [personal.id, 'Tim A'])).toBeNull();
      await actAsOwner(client);
    });
  });

  it.skipIf(noDatabase)('declares the two refusals BEFORE INSERT, row level, after the stale-admin re-check', async () => {
    const client = await connect();
    try {
      const { rows } = await client.query<{ table: string; trigger: string; definition: string }>(
        `select c.relname as table, t.tgname as trigger, pg_get_triggerdef(t.oid) as definition
           from pg_trigger t join pg_class c on c.oid = t.tgrelid
          where not t.tgisinternal and t.tgfoid = 'private.refuse_write_into_personal_account()'::regprocedure
          order by 1, 2`,
      );
      expect(rows.map((row) => [row.table, row.trigger])).toEqual([
        ['members', 'members_withheld_from_personal_account'],
        ['teams', 'teams_withheld_from_personal_account'],
      ]);
      for (const row of rows) {
        expect(row.definition).toContain(`BEFORE INSERT ON public.${row.table} FOR EACH ROW`);
        expect(row.trigger > `${row.table}_refuse_write_by_stale_admin`).toBe(true);
      }
    } finally {
      await client.end();
    }
  });
});

describe('create_organization: one account founds one organization (D3)', () => {
  it.skipIf(noDatabase)('lets two concurrent calls from one account found exactly one organization', async () => {
    const owner = await connect();
    const first = await connect();
    const second = await connect();
    let founder = '';
    try {
      const { rows: open } = await owner.query<{ open: boolean }>('select open from private.signup_settings where id');
      expect(open[0]?.open, 'seed.sql no longer opens signup_settings').toBe(true);
      founder = (await account(owner)).id;

      const call = async (client: Client): Promise<Answer> => {
        await client.query('begin');
        await actAs(client, founder);
        const answer = await create(client, input());
        await client.query('commit');
        return answer;
      };
      const answers = await Promise.all([call(first), call(second)]);
      const created = answers.filter((answer) => 'answer' in answer && answer.answer['code'] === 'ORGANIZATION_CREATED');
      expect(created, JSON.stringify(answers)).toHaveLength(1);
      expect(answers.filter((answer) => 'code' in answer && answer.message === 'ORGANIZATION_NOT_CREATABLE')).toHaveLength(1);
      const { rows } = await owner.query<{ n: number }>('select count(*)::int as n from public.organizations where founded_by = $1', [founder]);
      expect(rows[0]?.n).toBe(1);
    } finally {
      // BEST-EFFORT, in foreign-key order, so a failing cleanup never masks
      // the case's own failure (review of 19.3). The organization cascades
      // its members and every scoped row; 0002's zero-admins constraint
      // trigger lets a member go with its organization; the account goes
      // last, and its attempts have no foreign key.
      if (founder !== '') {
        for (const [sql, label] of [
          ['delete from public.organizations where founded_by = $1', 'organization'],
          ['delete from private.organization_attempts where auth_user_id = $1', 'attempts'],
          ['delete from auth.users where id = $1', 'account'],
        ] as const) {
          try {
            await owner.query(sql, [founder]);
          } catch (cause) {
            console.error(`create-organization race cleanup (${label})`, cause);
          }
        }
      }
      await Promise.allSettled([owner.end(), first.end(), second.end()]);
    }
  }, 30_000);
});
