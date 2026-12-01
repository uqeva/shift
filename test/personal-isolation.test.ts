import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Client } from 'pg';
import { describe, expect, it } from 'vitest';

import {
  argumentsFor,
  attempt,
  executableFunctions,
  publicRelations,
  refusedWrite,
  snapshot,
  unsweepable,
  type Callable,
  type Relation,
} from './catalog-sweep.ts';
import { FIXTURES, inRolledBackTransaction, noDatabase, organizationId } from './database.ts';
import { actAs, actAsOwner, foundPersonalAccount, type PersonalAccount } from './personal-account.ts';

/**
 * STORY 22.6 (D6, Q29, NFR-30; AD-29, P-9): a self-provisioned PERSONAL
 * ACCOUNT is isolated as every other organization, and the operator's
 * erasure script deletes it, and only it, on request.
 *
 * D6, AS REINTERPRETED (spec 22.6, Epic AC Deviations). Most cases of
 * `test/rls-isolation.test.ts` need a member-role colleague, a bystander or a
 * team, which a personal account refuses by design (Q32). This file runs the
 * suite's isolation properties over a personal fixture founded by
 * `create_organization` and filled as a person fills it
 * (`./personal-account.ts`), ENUMERATED FROM THE CATALOG, so a table, view or
 * function added later is swept without editing it:
 *
 *   - every public table and view: a session reads no row naming the other
 *     side's organization, members or accounts;
 *   - every public table with an `organization_id`: an insert, an update of a
 *     column the session may update, and a delete aimed at the other side
 *     change nothing;
 *   - every function `authenticated` may execute that takes an id: the other
 *     side's real ids are answered exactly as ids that exist nowhere;
 *   - Storage: no logo is written under the other side's prefix;
 *
 * outward (the personal account's admin toward the pilot and UJ-5) and
 * inward (each fixture's admin and member toward the personal account), with
 * a non-vacuity floor: each session reads its own rows in the tables it fills.
 *
 * DB-CONNECTING, and written UNRUN (the STRICT DATABASE RULE): CI's fresh
 * stack is its first run. Every case runs in one rolled-back transaction, and
 * every scene is built as the OWNER before the first `actAs`. Each function
 * call is undone at once (a savepoint rolled back whatever it answered), so a
 * live admin's write cannot change what the next call sees.
 */

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const ERASE = readFileSync(join(repoRoot, 'supabase', 'operator', 'delete-personal-account.sql'), 'utf8');

/** The sweeps call every function a few times per session: past the default 5 s. */
const SWEEP_TIMEOUT = 120_000;

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const IS_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** One side of a sweep: its organization and every id that names it or its people. */
interface Side {
  readonly organization: string;
  readonly ids: readonly string[];
}

/** An organization's id, its members' ids and their accounts' ids, as the owner. */
async function sideOf(client: Client, organization: string): Promise<Side> {
  const { rows } = await client.query<{ id: string | null }>(
    `select m.id::text as id from public.members as m where m.organization_id = $1
     union select m.auth_user_id::text from public.members as m where m.organization_id = $1 and m.auth_user_id is not null`,
    [organization],
  );
  return { organization, ids: [organization, ...rows.map(({ id }) => id).filter((id): id is string => id !== null)] };
}

/** A session's account in a fixture, by username, as the owner. */
async function accountOf(client: Client, organization: string, username: string): Promise<string> {
  const { rows } = await client.query<{ id: string }>(
    'select auth_user_id::text as id from public.members where organization_id = $1 and username = $2',
    [organization, username],
  );
  const id = rows[0]?.id;
  if (id === undefined) throw new Error(`no account ${username}`);
  return id;
}

/** The tables with an `organization_id`, and per table one column `authenticated` may update, as the owner. */
async function scopedTables(client: Client): Promise<{ name: string; updatable: string | null }[]> {
  const { rows } = await client.query<{ name: string; updatable: string | null }>(
    `select c.table_name as name,
            (select u.column_name from information_schema.columns as u
              where u.table_schema = 'public' and u.table_name = c.table_name and u.column_name <> 'organization_id'
                and has_column_privilege('authenticated', format('public.%I', u.table_name), u.column_name, 'UPDATE')
              order by u.ordinal_position limit 1) as updatable
       from information_schema.columns as c
       join information_schema.tables as t on t.table_schema = c.table_schema and t.table_name = c.table_name
      where c.table_schema = 'public' and c.column_name = 'organization_id' and t.table_type = 'BASE TABLE'
      order by 1`,
  );
  return rows;
}

/** A regular expression matching any of `ids`, for Postgres's `~`. */
const anyOf = (ids: readonly string[]): string => `(${ids.join('|')})`;

/** One call as the session, undone whatever it answered: its refusal code, or its rows as text. */
async function callUndone(client: Client, callable: Callable, values: readonly (string | null)[]): Promise<string> {
  const placeholders = callable.types.map((type, index) => `$${String(index + 1)}::${type}`).join(', ');
  await client.query('savepoint call');
  try {
    const { rows } = await client.query<{ answer: unknown }>(
      `select coalesce(pg_catalog.jsonb_agg(r::text), '[]'::jsonb) as answer from public."${callable.name}"(${placeholders}) as r`,
      [...values],
    );
    return JSON.stringify(rows[0]?.answer ?? null);
  } catch (cause) {
    return `refused ${(cause as { code?: string }).code ?? 'UNKNOWN'}`;
  } finally {
    await client.query('rollback to savepoint call');
    await client.query('release savepoint call');
  }
}

/**
 * An answer with the call's own arguments named by position, and every other
 * uuid but the target's blanked (a row the call made, undone): what two calls
 * that cannot tell a real id from an absent one must agree on.
 */
function normalized(answer: string, values: readonly (string | null)[]): string {
  let text = answer;
  values.forEach((value, index) => {
    if (value !== null && IS_UUID.test(value)) text = text.split(value).join(`<arg ${String(index + 1)}>`);
  });
  return text.replace(UUID, '<uuid>');
}

interface Prepared {
  readonly callable: Callable;
  readonly real: { values: (string | null)[]; realIds: number };
  readonly absent: { values: (string | null)[]; realIds: number };
}

/** Every executable function that takes an id, with the target's real ids and absent ones, as the owner. */
async function preparedCalls(client: Client, target: string): Promise<Prepared[]> {
  const all = await executableFunctions(client);
  const prepared: Prepared[] = [];
  for (const callable of all) {
    if (unsweepable(callable) !== null) continue;
    if (!callable.types.includes('uuid') && !callable.kinds.includes('c')) continue;
    const real = await argumentsFor(client, callable, target, true);
    const absent = await argumentsFor(client, callable, target, false);
    // THE ABSENT CALL KEEPS THE REAL CALL'S EQUALITIES (CI run of #403): two
    // parameters fed from one table get the same real row (`replace_conflict_member`'s
    // `p_member_id` and `p_replacement_id`), which a function may refuse for
    // being equal (23514) before it looks the ids up. Two different random ids
    // would reach a different check (23503), so the calls would differ by the
    // arguments' shape, not by whether the ids exist. Equal real ids get one
    // absent id, so only existence differs between the two calls.
    real.values.forEach((value, index) => {
      if (value === null || callable.types[index] !== 'uuid') return;
      const first = real.values.indexOf(value);
      if (first < index) absent.values[index] = absent.values[first] ?? null;
    });
    prepared.push({ callable, real, absent });
  }
  return prepared;
}

interface Sweep {
  /** Each place the session reached the target. */
  readonly offences: string[];
  /** The relations where the session read a row naming its own side. */
  readonly own: Set<string>;
}

/**
 * The session (already acting) against `target`: reads over every relation,
 * writes into every scoped table, and every prepared function.
 */
async function sweep(
  client: Client,
  relations: readonly Relation[],
  tables: readonly { name: string; updatable: string | null }[],
  calls: readonly Prepared[],
  self: Side,
  target: Side,
): Promise<Sweep> {
  const offences: string[] = [];
  const own = new Set<string>();
  const theirs = anyOf(target.ids);
  const ours = anyOf(self.ids);

  for (const relation of relations) {
    const read = await attempt<{ theirs: number; ours: number }>(
      client,
      `select count(*) filter (where r::text ~ $1)::int as theirs, count(*) filter (where r::text ~ $2)::int as ours
         from public."${relation.name}" as r`,
      [theirs, ours],
    );
    if ('refused' in read) {
      if (read.refused !== '42501') offences.push(`${relation.name}: a read ended ${read.refused}, not 42501`);
      continue;
    }
    if ((read.rows[0]?.theirs ?? 0) !== 0) offences.push(`${relation.name}: reads ${String(read.rows[0]?.theirs)} rows of the other side`);
    if ((read.rows[0]?.ours ?? 0) > 0) own.add(relation.name);
  }

  // Writes aimed at the other side: refused 42501 (row level security, or no
  // privilege) or matching no row, as `refusedWrite` reads the claimless
  // sweep's; any other ending is an offence to read (a NOT NULL or CHECK
  // refusal would hide a missing insert policy, review 1 of 22.6).
  const refused = (relation: Relation, verb: 'insert' | 'update' | 'delete', answer: Awaited<ReturnType<typeof attempt>>): void => {
    const offence = refusedWrite(relation, verb, answer);
    if (offence !== null) offences.push(`${offence} (toward the other side)`);
  };
  const table = (name: string): Relation => ({ name, kind: 'r', firstColumn: null });
  for (const { name, updatable } of tables) {
    refused(table(name), 'insert', await attempt(client, `insert into public."${name}" (organization_id) values ($1)`, [target.organization]));
    if (updatable !== null) {
      refused(table(name), 'update', await attempt(client, `update public."${name}" set "${updatable}" = "${updatable}" where organization_id = $1`, [target.organization]));
    }
    refused(table(name), 'delete', await attempt(client, `delete from public."${name}" where organization_id = $1`, [target.organization]));
  }
  refused(table('organizations'), 'update', await attempt(client, 'update public.organizations set name = name where id = $1', [target.organization]));
  refused(table('organizations'), 'delete', await attempt(client, 'delete from public.organizations where id = $1', [target.organization]));
  refused(
    table('storage.objects'),
    'insert',
    await attempt(client, "insert into storage.objects (bucket_id, name) values ('organization-logos', $1)", [`${target.organization}/logo`]),
  );

  // Every function: the other side's real ids answered as absent ones, and never named back.
  for (const { callable, real, absent } of calls) {
    if (real.realIds === 0) continue;
    const signature = `${callable.name}(${callable.types.join(', ')})`;
    const withReal = await callUndone(client, callable, real.values);
    const withAbsent = await callUndone(client, callable, absent.values);
    const passed = new Set(real.values.filter((value): value is string => value !== null));
    const named = target.ids.filter((id) => !passed.has(id) && withReal.includes(id));
    if (named.length > 0) offences.push(`${signature}: names the other side's ${named.join(', ')}`);
    if (normalized(withReal, real.values) !== normalized(withAbsent, absent.values)) {
      offences.push(`${signature}: ${withReal} ≠ ${withAbsent}`);
    }
  }

  return { offences, own };
}

/** The tables a personal account's admin reads its own rows in, after the fixture fills them. */
const OWN_FLOOR = ['organizations', 'members', 'shift_types', 'rotation_patterns', 'personal_assignments', 'leave_records', 'organization_holidays'];

describe('a self-provisioned personal account is isolated as every other organization (story 22.6, D6, Q29)', () => {
  it.skipIf(noDatabase).each(FIXTURES)(
    'reads, writes and calls nothing of $fixture as the personal account’s admin',
    async ({ slug }) => {
      await inRolledBackTransaction(async (client) => {
        // THE SCENE, AS THE OWNER, before any actAs.
        const personal = await foundPersonalAccount(client);
        const self = await sideOf(client, personal.id);
        const target = await sideOf(client, await organizationId(client, slug));
        const relations = await publicRelations(client);
        const tables = await scopedTables(client);
        const calls = await preparedCalls(client, target.organization);
        expect(tables.length, 'too few scoped tables for the sweep to mean anything').toBeGreaterThanOrEqual(25);
        expect(target.ids.length, 'the fixture must hold members, or zero rows proves nothing').toBeGreaterThan(3);
        const exercised = calls.filter(({ real }) => real.realIds > 0).length;
        expect(exercised, 'too few functions were called with a real id of the fixture').toBeGreaterThanOrEqual(15);
        const before = await snapshot(client);

        await actAs(client, personal.founder, { organization_id: personal.id });
        const { offences, own } = await sweep(client, relations, tables, calls, self, target);
        await actAsOwner(client);

        expect(offences).toEqual([]);
        expect(OWN_FLOOR.filter((name) => !own.has(name)), 'the personal admin did not read its own rows').toEqual([]);
        expect(await snapshot(client), 'a write as the personal account landed').toEqual(before);
      }, 'repeatable read');
    },
    SWEEP_TIMEOUT,
  );

  it.skipIf(noDatabase).each(FIXTURES.flatMap((fixture) => [
    { ...fixture, role: 'admin', username: fixture.admin },
    { ...fixture, role: 'member', username: fixture.member },
  ]))(
    'gives the $fixture $role nothing of the personal account',
    async ({ slug, username }) => {
      await inRolledBackTransaction(async (client) => {
        // THE SCENE, AS THE OWNER, before any actAs.
        const personal = await foundPersonalAccount(client);
        const target = await sideOf(client, personal.id);
        const organization = await organizationId(client, slug);
        const self = await sideOf(client, organization);
        const actor = await accountOf(client, organization, username);
        const relations = await publicRelations(client);
        const tables = await scopedTables(client);
        const calls = await preparedCalls(client, personal.id);
        const exercised = calls.filter(({ real }) => real.realIds > 0).length;
        expect(exercised, 'too few functions were called with a real id of the personal account').toBeGreaterThanOrEqual(5);
        const before = await snapshot(client);

        await actAs(client, actor, { organization_id: organization });
        const { offences, own } = await sweep(client, relations, tables, calls, self, target);
        await actAsOwner(client);

        expect(offences).toEqual([]);
        expect(own.has('members'), 'the session did not read its own organization').toBe(true);
        expect(await snapshot(client), `a write as the ${slug} session landed`).toEqual(before);
      }, 'repeatable read');
    },
    SWEEP_TIMEOUT,
  );
});

// ------------------------------------------------- the erasure script (P-9)

/** The operator's erasure, as the owner, inside the case's transaction (DEPLOY.md §7.8), with its notices. */
async function erase(client: Client, slug: string): Promise<string[]> {
  const notices: string[] = [];
  const listener = (notice: { message?: string | undefined }): void => {
    notices.push(notice.message ?? '');
  };
  client.on('notice', listener);
  try {
    await client.query("select set_config('shift.organization_slug', $1, true)", [slug]);
    await client.query(ERASE);
  } finally {
    client.off('notice', listener);
  }
  return notices;
}

/** The erasure's refusal, rolled back to before it: its code and message, or null. */
async function erasureRefusal(client: Client, slug: string): Promise<{ code: string; message: string } | null> {
  await client.query('savepoint erase');
  try {
    await erase(client, slug);
    await client.query('release savepoint erase');
    return null;
  } catch (cause) {
    await client.query('rollback to savepoint erase');
    const { code, message } = cause as { code?: string; message?: string };
    return { code: code ?? '', message: message ?? '' };
  }
}

/** Rows per scoped table (public and private) that name `organization`, as the owner. */
async function rowsOf(client: Client, organization: string, where: '=' | '<>'): Promise<Record<string, number>> {
  const { rows: tables } = await client.query<{ name: string }>(
    `select format('%I.%I', c.table_schema, c.table_name) as name
       from information_schema.columns as c
       join information_schema.tables as t on t.table_schema = c.table_schema and t.table_name = c.table_name
      where c.table_schema in ('public', 'private') and c.column_name = 'organization_id' and t.table_type = 'BASE TABLE'
      order by 1`,
  );
  const counts: Record<string, number> = {};
  for (const { name } of tables) {
    const { rows } = await client.query<{ n: number }>(`select count(*)::int as n from ${name} where organization_id ${where} $1`, [organization]);
    counts[name] = rows[0]?.n ?? -1;
  }
  return counts;
}

async function accountRows(client: Client, account: PersonalAccount): Promise<{ users: number; identities: number; attempts: number }> {
  const { rows } = await client.query<{ users: number; identities: number; attempts: number }>(
    `select (select count(*)::int from auth.users where id = $1) as users,
            (select count(*)::int from auth.identities where user_id = $1) as identities,
            (select count(*)::int from private.organization_attempts where auth_user_id = $1) as attempts`,
    [account.founder],
  );
  return rows[0] ?? { users: -1, identities: -1, attempts: -1 };
}

describe('the operator erases a personal account on request, and nothing else (story 22.6, P-9)', () => {
  it.skipIf(noDatabase)('deletes its rows, its history, its attempts and its one account in one statement, and counts them', async () => {
    await inRolledBackTransaction(async (client) => {
      const personal = await foundPersonalAccount(client);
      const others = await rowsOf(client, personal.id, '<>');
      const held = await rowsOf(client, personal.id, '=');
      const { rows: users } = await client.query<{ n: number }>('select count(*)::int as n from auth.users');
      // Non-vacuity: the account holds rows in the tables the population filled, its history and its attempt.
      for (const table of ['public.members', 'public.shift_types', 'public.leave_records', 'public.notification_outbox', 'public.audit_events']) {
        expect(held[table] ?? 0, table).toBeGreaterThan(0);
      }
      expect(await accountRows(client, personal)).toEqual({ users: 1, identities: 1, attempts: 1 });

      const notices = await erase(client, personal.slug);

      const { rows: organization } = await client.query('select 1 from public.organizations where id = $1', [personal.id]);
      expect(organization).toEqual([]);
      const left = Object.entries(await rowsOf(client, personal.id, '=')).filter(([, n]) => n !== 0);
      expect(left, 'a row of the erased account is left').toEqual([]);
      expect(await accountRows(client, personal)).toEqual({ users: 0, identities: 0, attempts: 0 });
      // Nothing of anyone else.
      expect(await rowsOf(client, personal.id, '<>')).toEqual(others);
      const { rows: after } = await client.query<{ n: number }>('select count(*)::int as n from auth.users');
      expect(after[0]?.n).toBe((users[0]?.n ?? 0) - 1);
      // The count, for the reply to the person.
      const total = Object.values(held).reduce((sum, n) => sum + n, 0);
      expect(notices.at(-1)).toContain(`personal account ${personal.slug} (${personal.email}) erased: ${String(total)} rows held, its history included;`);
      expect(notices.at(-1)).toMatch(/; 1 attempts; 1 account$/);
    });
  });

  it.skipIf(noDatabase)('refuses a missing or unknown slug and an organization that is not personal, changing nothing', async () => {
    await inRolledBackTransaction(async (client) => {
      const personal = await foundPersonalAccount(client);
      const pilot = FIXTURES[0];
      const pilotId = await organizationId(client, pilot.slug);
      const pilotRows = await rowsOf(client, pilotId, '=');
      const held = await rowsOf(client, personal.id, '=');

      expect(await erasureRefusal(client, '  ')).toEqual({ code: '22023', message: 'ORGANIZATION_SLUG_MISSING' });
      expect(await erasureRefusal(client, 'o-nikadpostojao')).toEqual({ code: 'P0002', message: 'ORGANIZATION_UNKNOWN' });
      expect(await erasureRefusal(client, pilot.slug)).toEqual({ code: '22023', message: 'ORGANIZATION_NOT_PERSONAL' });
      expect(await rowsOf(client, pilotId, '=')).toEqual(pilotRows);

      // Converted to an organization (DEPLOY.md §7.7), it is never erased by this script.
      await client.query("select set_config('shift.organization_slug', $1, true)", [personal.slug]);
      await client.query(readFileSync(join(repoRoot, 'supabase', 'operator', 'convert-personal-account.sql'), 'utf8'));
      expect(await erasureRefusal(client, personal.slug)).toEqual({ code: '22023', message: 'ORGANIZATION_NOT_PERSONAL' });
      // The conversion adds one history entry; nothing else moved.
      expect({ ...(await rowsOf(client, personal.id, '=')), 'public.audit_events': 0 }).toEqual({ ...held, 'public.audit_events': 0 });
      expect(await accountRows(client, personal)).toEqual({ users: 1, identities: 1, attempts: 1 });
    });
  });

  it.skipIf(noDatabase)('refuses a personal account that holds a second member, changing nothing', async () => {
    await inRolledBackTransaction(async (client) => {
      // THE SCENE, AS THE OWNER: a second member let past 0086's refusal the
      // one way it allows (`shift.founding_account` naming that account),
      // which no session can do. The script must never erase two people.
      const personal = await foundPersonalAccount(client);
      const other = randomUUID();
      const address = `druga-${other}@example.com`;
      await client.query(
        `insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                                 created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new)
         values ('00000000-0000-0000-0000-000000000000', $1, 'authenticated', 'authenticated', $2, now(), '{}'::jsonb, '{}'::jsonb,
                 now(), now(), '', '', '', '')`,
        [other, address],
      );
      await client.query("select set_config('shift.founding_account', $1, true)", [other]);
      await client.query(
        `insert into public.members (organization_id, auth_user_id, name, username, email, role, leave_allowance_days)
         values ($1, $2, 'Druga osoba', private.email_identity_username($3), $3, 'member_role', 20)`,
        [personal.id, other, address],
      );
      await client.query("select set_config('shift.founding_account', '', true)");
      const held = await rowsOf(client, personal.id, '=');

      expect(await erasureRefusal(client, personal.slug)).toEqual({ code: '55000', message: 'PERSONAL_ACCOUNT_NOT_SINGLE' });
      expect(await rowsOf(client, personal.id, '=')).toEqual(held);
      expect(await accountRows(client, personal)).toEqual({ users: 1, identities: 1, attempts: 1 });
    });
  });

  it.skipIf(noDatabase)('refuses an account with a file in Storage, until the operator removes it there', async () => {
    await inRolledBackTransaction(async (client) => {
      const personal = await foundPersonalAccount(client);
      // The logo, as its admin writes it (0005's policy), then the owner again.
      await actAs(client, personal.founder, { organization_id: personal.id });
      await client.query("insert into storage.objects (bucket_id, name, owner_id) values ('organization-logos', $1, $2)", [
        `${personal.id}/logo`,
        personal.founder,
      ]);
      await actAsOwner(client);

      expect(await erasureRefusal(client, personal.slug)).toEqual({ code: '55000', message: 'ORGANIZATION_HAS_FILES' });
      const { rows } = await client.query('select 1 from public.organizations where id = $1', [personal.id]);
      expect(rows).toHaveLength(1);
      expect(await accountRows(client, personal)).toEqual({ users: 1, identities: 1, attempts: 1 });
    });
  });
});
