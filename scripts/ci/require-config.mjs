// Fails a deploy job before any remote command runs, naming every required
// secret or variable that is missing or malformed, rather than letting the
// first CLI call fail with an authorization error that reads like a paused
// project (DEPLOY.md §0).
//
//   node scripts/ci/require-config.mjs --environment staging \
//     secret:SUPABASE_ACCESS_TOKEN var:SUPABASE_PROJECT_REF:project-ref ...
//
// Each `kind:NAME[:format]` is looked up as the environment variable NAME,
// which the workflow maps from `secrets.NAME` or `vars.NAME`. A value is
// refused when it is absent, when it has leading or trailing whitespace (a
// dashboard paste with a newline is the usual way), or when it does not have
// its format's shape. Values are never printed.
//
// Exit codes: 0 all good, 1 something missing or malformed, 2 usage error
// (including no requirements at all — a check of nothing is not a pass).

import { createECDH } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * The shapes a value can be checked against. Each returns a reason, or null.
 *
 * @type {Readonly<Record<string, (value: string) => string | null>>}
 */
export const FORMATS = {
  // Supabase project refs are 20 lowercase letters and digits.
  'project-ref': (value) =>
    /^[a-z0-9]{20}$/.test(value) ? null : 'is not a Supabase project ref (20 lowercase letters and digits)',
  publishable: (value) =>
    /^sb_publishable_[A-Za-z0-9_-]+$/.test(value) ? null : 'is not a publishable key (sb_publishable_…)',
  secret: (value) => (/^sb_secret_[A-Za-z0-9_-]+$/.test(value) ? null : 'is not a secret key (sb_secret_…)'),
  // Story 10.1: the email provider's key, which only `notify` reads (AD-17).
  resend: (value) => (/^re_[A-Za-z0-9_-]+$/.test(value) ? null : 'is not a Resend API key (re_…)'),
  // The bearer token the `notify` cron job sends from Vault. Guessable is no
  // secret: at least 32 characters, and nothing a header could mangle.
  'invoke-secret': (value) =>
    /^[A-Za-z0-9_-]{32,}$/.test(value)
      ? null
      : 'is not an invoke secret (at least 32 letters, digits, - or _; `openssl rand -hex 32`)',
  // Story 10.4: the VAPID key pair, as `web-push generate-vapid-keys` prints it
  // (unpadded base64url: a 65-byte public key, a 32-byte private key), and its
  // subject, the same shapes `notify` checks.
  'vapid-public': (value) =>
    /^[A-Za-z0-9_-]{87}$/.test(value) ? null : 'is not a VAPID public key (87 base64url characters)',
  'vapid-private': (value) =>
    /^[A-Za-z0-9_-]{43}$/.test(value) ? null : 'is not a VAPID private key (43 base64url characters)',
  'vapid-subject': (value) =>
    /^(?:mailto:[^<>@\s]+@[^<>@\s]+\.[^<>@\s]+|https:\/\/\S+)$/.test(value)
      ? null
      : 'is not a VAPID subject (mailto:addr or an https URL)',
  // Story 20.6: the self-hosted stack's configuration (DEPLOY.md §8.2).
  // The stack's public API origin (Kong's domain), `https://api.<domain>`.
  'https-origin': (value) => (isOrigin(value, ['https:']) ? null : 'is not a bare https origin (https://host, no path)'),
  // Postgres's host on the tailnet (H-5): a full MagicDNS name or a Tailscale
  // address, never a public name, a bare label (the runner's own DNS search
  // domain could answer it), a URL, a user@ or a port. The superuser password
  // goes to it.
  'tailnet-host': (value) =>
    isTailnetHost(value) ? null : 'is not a tailnet host (<name>.<tailnet>.ts.net, or an address in 100.64.0.0/10)',
  port: (value) =>
    /^[1-9][0-9]{0,4}$/.test(value) && Number(value) <= 65535 ? null : 'is not a TCP port (1–65535)',
  // Coolify's API is reached over the tailnet only (H-2).
  'tailnet-url': (value) => tailnetUrlProblem(value),
  // Coolify's resource ids are lowercase letters and digits.
  'coolify-uuid': (value) =>
    /^[a-z0-9]{8,64}$/.test(value) ? null : 'is not a Coolify resource uuid (lowercase letters and digits)',
  // A Coolify (Laravel Sanctum) API token: `<id>|<token>`.
  'coolify-token': (value) =>
    /^[0-9]+\|[A-Za-z0-9]{32,}$/.test(value) ? null : 'is not a Coolify API token (<id>|<token>)',
  'ts-oauth-secret': (value) =>
    /^tskey-client-[A-Za-z0-9-]{16,}$/.test(value) ? null : 'is not a Tailscale OAuth client secret (tskey-client-…)',
};

/**
 * @param {string} value
 * @param {readonly string[]} protocols
 */
function isOrigin(value, protocols) {
  try {
    const url = new URL(value);
    return protocols.includes(url.protocol) && url.origin === value;
  } catch {
    return false;
  }
}

/**
 * A tailnet host: a full MagicDNS name (`<name>.<tailnet>.ts.net`) or a
 * Tailscale address (100.64.0.0/10). A bare label is refused: if MagicDNS is
 * not answering, the runner's own search domain would resolve it.
 *
 * @param {string} host
 */
function isTailnetHost(host) {
  const label = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?';
  if (new RegExp(`^${label}\\.(?:${label}\\.)*ts\\.net$`).test(host)) return true;
  const octet = '(?:25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9]?[0-9])';
  return new RegExp(`^100\\.(?:6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\\.${octet}\\.${octet}$`).test(host);
}

/**
 * Coolify's API, on the tailnet only (H-2): http or https, to a tailnet host.
 *
 * @param {string} value
 * @returns {string | null}
 */
function tailnetUrlProblem(value) {
  const shape = 'is not a Coolify API origin on the tailnet (http://<name>.<tailnet>.ts.net:<port>, lowercase, no path)';
  if (!isOrigin(value, ['http:', 'https:'])) return shape;
  return isTailnetHost(new URL(value).hostname) ? null : `${shape}: the host is not a tailnet host`;
}

/**
 * @typedef {{ kind: 'secret' | 'var', name: string, format: string | null }} Requirement
 * @typedef {{ requirement: Requirement, reason: string }} Problem
 */

/**
 * @param {readonly string[]} specs
 * @returns {Requirement[]}
 */
export function parseRequirements(specs) {
  return specs.map((spec) => {
    const match = /^(secret|var):([A-Z][A-Z0-9_]*)(?::([a-z-]+))?$/.exec(spec);
    if (match === null) {
      throw new Error(`not a requirement (expected secret:NAME, var:NAME or kind:NAME:format): ${spec}`);
    }
    const [, kind, name = '', format = null] = match;
    if (format !== null && !(format in FORMATS)) throw new Error(`unknown format "${format}" in ${spec}`);
    return { kind: kind === 'secret' ? 'secret' : 'var', name, format };
  });
}

/**
 * Every requirement that is missing or malformed, with the reason.
 *
 * @param {readonly Requirement[]} requirements
 * @param {Readonly<Record<string, string | undefined>>} env
 * @returns {Problem[]}
 */
export function problems(requirements, env) {
  /** @type {Problem[]} */
  const found = [];
  for (const requirement of requirements) {
    const value = env[requirement.name] ?? '';
    if (value.trim() === '') {
      found.push({ requirement, reason: 'is not set' });
    } else if (value !== value.trim()) {
      found.push({ requirement, reason: 'has leading or trailing whitespace' });
    } else if (requirement.format !== null) {
      const reason = FORMATS[requirement.format]?.(value) ?? null;
      if (reason !== null) found.push({ requirement, reason });
    }
  }

  // Story 10.4: the VAPID public key must be the private key's own. A pair
  // that does not match signs every push with a key no device subscribed
  // under, and every push service refuses it, so the deploy fails here.
  const privateKey = requirements.find((requirement) => requirement.format === 'vapid-private');
  const publicKey = requirements.find((requirement) => requirement.format === 'vapid-public');
  if (
    privateKey !== undefined &&
    publicKey !== undefined &&
    !found.some(({ requirement }) => requirement === privateKey || requirement === publicKey)
  ) {
    const reason = vapidPairProblem(env[privateKey.name] ?? '', env[publicKey.name] ?? '', privateKey.name);
    if (reason !== null) found.push({ requirement: publicKey, reason });
  }
  return found;
}

/**
 * Why a VAPID public key is not the private key's own, or `null` when it is.
 * Never names either value.
 *
 * @param {string} privateKey unpadded base64url, 32 bytes
 * @param {string} publicKey unpadded base64url, 65 bytes
 * @param {string} privateName the private key's variable name, for the reason
 * @returns {string | null}
 */
export function vapidPairProblem(privateKey, publicKey, privateName = 'VAPID_PRIVATE_KEY') {
  try {
    const ecdh = createECDH('prime256v1');
    ecdh.setPrivateKey(Buffer.from(privateKey, 'base64url'));
    return ecdh.getPublicKey('base64url') === publicKey ? null : `is not the public key of ${privateName} (not one key pair)`;
  } catch {
    return `cannot be checked: ${privateName} is not a P-256 private key`;
  }
}

/**
 * Story 19.1 (AD-21's third switch): the build variables an environment may
 * not carry, whatever the job asks for. Unset, empty or exactly `false`
 * passes. Production refused `VITE_SIGNUP_ENABLED` here until the founder's
 * go (FD-12, 2026-12-02); story 20.10, the reviewed PR of DEPLOY.md §9.15
 * (H 6 step 1), lifted that refusal for production. An open door still needs
 * `VITE_LEGAL_BASE_URL` (below) and production still needs
 * `VITE_CONTACT_EMAIL`. Closing production for good is a PR that puts
 * `production: ['VITE_SIGNUP_ENABLED']` back.
 *
 * @type {Readonly<Record<string, readonly string[]>>}
 */
export const REFUSED_BY_ENVIRONMENT = {};

/**
 * Story 20.10 (DEPLOY.md §8.1 step 13, §9.15): the state the production
 * deploy job's door check expects, from the `production` environment's
 * `SIGNUP_DOOR` variable. Unset or empty is `shut`, the state production
 * stands up in. Any other spelling is refused here, before anything deploys,
 * so a typo cannot reach the check at the end of a release.
 */
export const SIGNUP_DOOR_STATES = ['shut', 'open'];

/**
 * Why `SIGNUP_DOOR` is not a state the door check knows, or `null`. Checked
 * in every environment that sets it; only production's deploy job reads it.
 *
 * @param {Readonly<Record<string, string | undefined>>} env
 * @returns {{ name: string, reason: string }[]}
 */
export function signupDoorProblems(env) {
  const value = env['SIGNUP_DOOR'] ?? '';
  if (value !== '' && !SIGNUP_DOOR_STATES.includes(value)) {
    return [{ name: 'SIGNUP_DOOR', reason: 'is neither shut nor open (unset means shut)' }];
  }
  // A door declared open ships the signup screens too, so the legal base
  // check above applies to it (/registracija links the terms and privacy
  // notice). The reverse, screens on a door still declared shut, is §9.15's
  // step 1 and passes.
  if (value === 'open' && env['VITE_SIGNUP_ENABLED'] !== 'true') {
    return [{ name: 'SIGNUP_DOOR', reason: 'is open while VITE_SIGNUP_ENABLED is not true' }];
  }
  return [];
}

/**
 * The variables refused for this environment that are set to anything but
 * empty or `false`. Never names a value.
 *
 * @param {string} environment
 * @param {Readonly<Record<string, string | undefined>>} env
 * @returns {string[]}
 */
export function refusedFor(environment, env) {
  return (REFUSED_BY_ENVIRONMENT[environment] ?? []).filter((name) => {
    const value = env[name] ?? '';
    return value !== '' && value !== 'false';
  });
}

/**
 * Story 22.2 (AD-29, P-7): the domains a contact address may not have in
 * production: the reserved and placeholder names (RFC 2606, RFC 6761), as the
 * landing's own build refuses them (`apps/landing/build.ts`,
 * `RESERVED_DOMAINS`). A trailing dot is stripped first.
 */
export const RESERVED_CONTACT_DOMAINS = ['invalid', 'test', 'example', 'localhost', 'example.com', 'example.org', 'example.net'];

/** The app's own pattern (`apps/web/src/lib/contact.ts`), held equal by `test/ci-scripts.test.ts`. */
export const CONTACT_EMAIL = /^[A-Za-z0-9._+-]+@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/;

/**
 * Why a contact address is not one a production build may carry, or `null`.
 * Never names the value.
 *
 * @param {string} value
 * @returns {string | null}
 */
export function contactEmailProblem(value) {
  if (value.length > 254 || !CONTACT_EMAIL.test(value)) {
    return 'is not an e-mail address (local@domain.tld)';
  }
  const host = value.slice(value.indexOf('@') + 1).toLowerCase().replace(/\.$/, '');
  return RESERVED_CONTACT_DOMAINS.some((reserved) => host === reserved || host.endsWith(`.${reserved}`))
    ? 'is a reserved or placeholder domain, refused in production'
    : null;
}

/**
 * Story 22.2 (AD-29, P-7): the build variables an environment MUST carry,
 * whatever the job asks for, each with its check. `VITE_CONTACT_EMAIL` is the
 * address *Za tvrtke i organizacije: javi nam se* opens; production's bundle
 * may not ship without a real one. An environment rule, as
 * `REFUSED_BY_ENVIRONMENT` is, so the two deploy jobs' requirement lists stay
 * equal. Staging is not refused (DEPLOY.md §8.2 says to set it there too).
 *
 * @type {Readonly<Record<string, Readonly<Record<string, (value: string) => string | null>>>>}
 */
export const REQUIRED_BY_ENVIRONMENT = {
  production: { VITE_CONTACT_EMAIL: contactEmailProblem },
};

/**
 * The variables this environment must carry that are missing or refused, each
 * with the reason. Never names a value.
 *
 * @param {string} environment
 * @param {Readonly<Record<string, string | undefined>>} env
 * @returns {{ name: string, reason: string }[]}
 */
export function requiredFor(environment, env) {
  return Object.entries(REQUIRED_BY_ENVIRONMENT[environment] ?? {}).flatMap(([name, check]) => {
    const value = env[name] ?? '';
    if (value.trim() === '') return [{ name, reason: 'is not set' }];
    if (value !== value.trim()) return [{ name, reason: 'has leading or trailing whitespace' }];
    const reason = check(value);
    return reason === null ? [] : [{ name, reason }];
  });
}

/**
 * Story 22.5 (AD-28 as amended, O2): why a legal base is not the public
 * page's origin, or `null`: a bare `https:` origin (no user, path, query or
 * fragment) whose host is not a reserved or placeholder name. The page there
 * serves `/uvjeti-koristenja` and `/privatnost`. Never names the value.
 *
 * @param {string} value
 * @returns {string | null}
 */
export function legalBaseProblem(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return 'is not a bare https origin (https://host, no path)';
  }
  const bare = value.replace(/\/$/, '');
  if (url.protocol !== 'https:' || url.username !== '' || url.password !== '' || url.origin !== bare.toLowerCase()) {
    return 'is not a bare https origin (https://host, no path)';
  }
  const host = url.hostname.replace(/\.$/, '');
  return RESERVED_CONTACT_DOMAINS.some((reserved) => host === reserved || host.endsWith(`.${reserved}`))
    ? 'is a reserved or placeholder domain'
    : null;
}

/**
 * Story 22.5 (AD-28 as amended, O2; `SECURITY-REVIEW-EPIC-19.md` H 5b): in
 * ANY environment, a door that is open (`VITE_SIGNUP_ENABLED` set to anything
 * but empty or `false`) needs `VITE_LEGAL_BASE_URL`, so `/registracija` always
 * links the terms and the privacy notice. A legal base that is set is checked
 * whether the door is open or not. Never names a value.
 *
 * @param {Readonly<Record<string, string | undefined>>} env
 * @returns {{ name: string, reason: string }[]}
 */
export function legalBaseProblems(env) {
  const signup = env['VITE_SIGNUP_ENABLED'] ?? '';
  const open = signup !== '' && signup !== 'false';
  const value = env['VITE_LEGAL_BASE_URL'] ?? '';
  if (value.trim() === '') {
    return open ? [{ name: 'VITE_LEGAL_BASE_URL', reason: 'is not set, and VITE_SIGNUP_ENABLED opens the signup door' }] : [];
  }
  if (value !== value.trim()) return [{ name: 'VITE_LEGAL_BASE_URL', reason: 'has leading or trailing whitespace' }];
  const reason = legalBaseProblem(value);
  return reason === null ? [] : [{ name: 'VITE_LEGAL_BASE_URL', reason }];
}

/**
 * The requirements whose value is absent or whitespace-only.
 *
 * @param {readonly Requirement[]} requirements
 * @param {Readonly<Record<string, string | undefined>>} env
 * @returns {Requirement[]}
 */
export function missing(requirements, env) {
  return problems(requirements, env)
    .filter(({ reason }) => reason === 'is not set')
    .map(({ requirement }) => requirement);
}

/**
 * One line per problem, in GitHub's annotation syntax.
 *
 * @param {readonly (Problem | Requirement)[]} found
 * @param {string} environment
 * @returns {string[]}
 */
export function describe(found, environment) {
  return found.map((entry) => {
    const { requirement, reason } =
      'requirement' in entry ? entry : { requirement: entry, reason: 'is not set' };
    const what = requirement.kind === 'secret' ? 'secret' : 'variable';
    const title = reason === 'is not set' ? `Missing ${what}` : `Invalid ${what}`;
    return (
      `::error title=${title}::${requirement.name} ${reason}. Set it as an Actions ${what} ` +
      `on the "${environment}" environment (DEPLOY.md §8.2).`
    );
  });
}

/** @param {readonly string[]} argv */
function main(argv) {
  const at = argv.indexOf('--environment');
  const environment = at === -1 ? 'repository' : (argv[at + 1] ?? 'repository');
  const specs = at === -1 ? argv : argv.filter((_, index) => index !== at && index !== at + 1);

  if (specs.length === 0) {
    console.error('usage: node scripts/ci/require-config.mjs [--environment NAME] kind:NAME[:format] ...');
    process.exit(2);
  }

  let requirements;
  try {
    requirements = parseRequirements(specs);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(2);
  }

  const refused = refusedFor(environment, process.env);
  for (const name of refused) {
    process.stdout.write(
      `::error title=Refused variable::${name} is set for "${environment}", which may not open the signup door ` +
        '(AD-21, D-S5): unset it on the environment, or open the door by a reviewed PR (DEPLOY.md §9.9).\n',
    );
  }

  const required = requiredFor(environment, process.env);
  for (const { name, reason } of required) {
    process.stdout.write(
      `::error title=Required variable::${name} ${reason} for "${environment}" (AD-29, P-7): set it as an Actions ` +
        `variable on the "${environment}" environment (DEPLOY.md §8.2).\n`,
    );
  }

  const legal = legalBaseProblems(process.env);
  for (const { name, reason } of legal) {
    process.stdout.write(
      `::error title=Refused variable::${name} ${reason} for "${environment}" (AD-28, O2): set it as an Actions ` +
        `variable on the "${environment}" environment to the public page's origin, or close the signup door (DEPLOY.md §8.2, §9.14).\n`,
    );
  }

  const door = signupDoorProblems(process.env);
  for (const { name, reason } of door) {
    process.stdout.write(
      `::error title=Refused variable::${name} ${reason} for "${environment}" (story 20.10): set it to shut or open ` +
        `on the "${environment}" environment, as the door stands (DEPLOY.md §8.1 step 13, §9.15).\n`,
    );
  }

  const found = problems(requirements, process.env);
  if (found.length === 0 && refused.length === 0 && required.length === 0 && legal.length === 0 && door.length === 0) {
    console.warn(`all ${String(specs.length)} required secrets and variables are set for ${environment}`);
    return;
  }

  // Annotations are read from stdout.
  for (const line of describe(found, environment)) process.stdout.write(`${line}\n`);
  console.error(
    `${String(found.length + required.length)} required item(s) missing or invalid, ${String(refused.length + legal.length + door.length)} refused: ` +
      [
        ...found.map(({ requirement }) => requirement.name),
        ...required.map(({ name }) => name),
        ...refused,
        ...legal.map(({ name }) => name),
        ...door.map(({ name }) => name),
      ].join(', '),
  );
  process.exit(1);
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2));
}
