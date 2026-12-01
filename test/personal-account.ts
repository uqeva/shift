import { randomUUID } from 'node:crypto';

import type { Client } from 'pg';

/**
 * STORY 22.6 (D6, P-9; AD-29): a self-provisioned PERSONAL ACCOUNT as a test
 * fixture, founded the one way production founds one, `create_organization`
 * called by a verified email identity's session, then filled with one row in
 * each table a personal account writes as it is used (its shift types, its
 * turnus and schedule version, a single day, leave, a holiday, a feed token
 * and a queued message).
 *
 * Shared by `test/personal-isolation.test.ts` (D6 and the erasure script) and
 * `test/notify-boundary.test.ts` (the personal claim row). Every write here
 * runs as the OWNER on the caller's connection, inside the caller's
 * transaction, and the connection is the owner again when it returns (DB-TEST
 * SCENES ARE BUILT AS THE OWNER, BEFORE `actAs`): the one session step is the
 * founding call itself, as the founder, reset at once. Nothing is committed
 * by this module: the caller's transaction rolls it back.
 */

export interface PersonalAccount {
  /** The organization's id. */
  readonly id: string;
  /** Its generated slug (`o-` and twelve characters, 0086). */
  readonly slug: string;
  /** The founder's auth account. */
  readonly founder: string;
  /** The founder's address, an email identity's. */
  readonly email: string;
  /** The one member row, the Founding Admin. */
  readonly member: string;
  /** Every id the population wrote, by table. */
  readonly rows: Readonly<Record<string, readonly string[]>>;
}

/** The person's name the founding sends, trimmed by the definer. */
export const PERSONAL_NAME = 'Ivana Horvat';

/** Become `authUserId` as PostgREST would: `set local role authenticated` with the claims. */
export async function actAs(client: Client, authUserId: string, claims: Record<string, unknown> = {}): Promise<void> {
  await client.query('select set_config($1, $2, true)', [
    'request.jwt.claims',
    JSON.stringify({ sub: authUserId, role: 'authenticated', ...claims }),
  ]);
  await client.query('set local role authenticated');
}

/**
 * Back to the owner (the test connection's own role). The claims STAY, as
 * `create-organization.test.ts` leaves them: the population's leave and
 * schedule inserts then reach `notify_members` with `auth.uid()` the founder,
 * who is not notified of their own write (0073), so the fixture queues only
 * its one message. Clearing them would queue more (review 1 of 22.6).
 */
export async function actAsOwner(client: Client): Promise<void> {
  await client.query('reset role');
}

async function one(client: Client, sql: string, values: readonly unknown[]): Promise<string> {
  const { rows } = await client.query<{ id: string }>(sql, [...values]);
  const id = rows[0]?.id;
  if (id === undefined) throw new Error(`personal fixture: no row from ${sql.split('\n')[0] ?? sql}`);
  return id;
}

/**
 * A personal account, founded and populated, as the owner. The door is opened
 * and the ceilings raised for the caller's transaction only (rolled back with
 * it), as `test/create-organization.test.ts` does.
 */
export async function foundPersonalAccount(client: Client): Promise<PersonalAccount> {
  await client.query(
    'update private.signup_settings set open = true, organizations_per_day = 1000, attempts_per_account = 1000 where id',
  );

  // A verified email identity's account, with its identity row (seed recipe).
  const founder = randomUUID();
  const email = `personal-${founder}@example.com`;
  await client.query(
    `insert into auth.users (
       instance_id, id, aud, role, email, email_confirmed_at,
       raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
       confirmation_token, recovery_token, email_change, email_change_token_new
     ) values (
       '00000000-0000-0000-0000-000000000000', $1, 'authenticated', 'authenticated', $2, now(),
       jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')), '{}'::jsonb,
       now(), now(), '', '', '', ''
     )`,
    [founder, email],
  );
  await client.query(
    `insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
     values ($1::text, $1::uuid,
             jsonb_build_object('sub', $1::text, 'email', $2::text, 'email_verified', true, 'phone_verified', false),
             'email', now(), now())`,
    [founder, email],
  );

  // The founding, as the founder's claimless session (0086's five arguments).
  await actAs(client, founder);
  const { rows: answers } = await client.query<{ answer: { code?: string; organizationId?: string } }>(
    'select public.create_organization($1, $2, $3, $4, $5) as answer',
    [`  ${PERSONAL_NAME} `, 'Europe/Zagreb', 1, 1, 20],
  );
  await actAsOwner(client);
  const answer = answers[0]?.answer;
  if (answer?.code !== 'ORGANIZATION_CREATED' || answer.organizationId === undefined) {
    throw new Error(`personal fixture: the founding answered ${JSON.stringify(answer)}`);
  }
  const id = answer.organizationId;

  const { rows: found } = await client.query<{ slug: string; member: string; personal: boolean }>(
    `select o.slug, m.id::text as member, o.personal
       from public.organizations as o join public.members as m on m.organization_id = o.id
      where o.id = $1`,
    [id],
  );
  const account = found[0];
  if (account === undefined || found.length !== 1 || !account.personal) {
    throw new Error(`personal fixture: ${String(found.length)} member rows, personal ${String(account?.personal)}`);
  }
  const { member } = account;

  // The population, as a person uses the account: every row attributed to them.
  const shiftType = await one(
    client,
    `insert into public.shift_types (organization_id, name, is_working, created_by)
     values ($1, 'Osobna smjena', true, $2) returning id::text as id`,
    [id, founder],
  );
  const pattern = await one(
    client,
    'insert into public.rotation_patterns (organization_id, created_by) values ($1, $2) returning id::text as id',
    [id, founder],
  );
  const steps = [
    await one(
      client,
      `insert into public.rotation_steps (organization_id, pattern_id, position, shift_type_id, created_by)
       values ($1, $2, 0, $3, $4) returning id::text as id`,
      [id, pattern, shiftType, founder],
    ),
    await one(
      client,
      `insert into public.rotation_steps (organization_id, pattern_id, position, shift_type_id, created_by)
       values ($1, $2, 1, $3, $4) returning id::text as id`,
      [id, pattern, shiftType, founder],
    ),
  ];
  const version = await one(
    client,
    `insert into public.member_schedule_versions (organization_id, member_id, effective_from, source, pattern_id, offset_step_id, created_by)
     values ($1, $2, current_date + 7, 'PERSONAL', $3, $4, $5) returning id::text as id`,
    [id, member, pattern, steps[0], founder],
  );
  const assignment = await one(
    client,
    `insert into public.personal_assignments (organization_id, member_id, date, kind, shift_type_id, created_by)
     values ($1, $2, current_date + 10, 'SHIFT', $3, $4) returning id::text as id`,
    [id, member, shiftType, founder],
  );
  const leave = await one(
    client,
    `insert into public.leave_records (organization_id, member_id, during, created_by)
     values ($1, $2, daterange(current_date + 20, current_date + 21, '[]'), $3) returning id::text as id`,
    [id, member, founder],
  );
  const holiday = await one(
    client,
    `insert into public.organization_holidays (organization_id, date, name, created_by)
     values ($1, current_date + 30, 'Osobni blagdan', $2) returning id::text as id`,
    [id, founder],
  );
  const token = await one(
    client,
    `insert into public.calendar_feed_tokens (organization_id, member_id, token_hash, created_by)
     values ($1, $2, sha256(convert_to($3, 'UTF8')), $4) returning id::text as id`,
    [id, member, `personal-feed-${randomUUID()}`, founder],
  );
  const message = await one(
    client,
    `insert into public.notification_outbox (organization_id, code, subject_id, recipient_member_id, channel, operands)
     values ($1, 'LEAVE_REQUEST_APPROVED', gen_random_uuid(), $2, 'email', '{"startDate":"2046-03-02","endDate":"2046-03-06"}')
     returning id::text as id`,
    [id, member],
  );

  return {
    id,
    slug: account.slug,
    founder,
    email,
    member,
    rows: {
      shift_types: [shiftType],
      rotation_patterns: [pattern],
      rotation_steps: steps,
      member_schedule_versions: [version],
      personal_assignments: [assignment],
      leave_records: [leave],
      organization_holidays: [holiday],
      calendar_feed_tokens: [token],
      notification_outbox: [message],
    },
  };
}
