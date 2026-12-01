// Writes the two local env files the E2E suite needs (`e2e/README.md`) from
// `supabase status -o json`:
//
//   apps/web/.env.local       VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY,
//                             VITE_VAPID_PUBLIC_KEY (a fixed local one)
//   supabase/functions/.env   the function's keys and its allowed origin, and
//                             (story 17.3) `remind`'s invoke secret, made
//                             fresh and random for this stack
//
// Both files are gitignored. Nothing is echoed: the keys go from the CLI's
// stdout straight into files created with mode 0600, and the log names the
// files only. An existing file is kept unless `--force` is passed, so running
// this in a developer checkout cannot silently replace keys someone set.
//
//   node scripts/ci/write-local-env.mjs [--force]
//
// For tests only: `--status-file <json>` reads the status from a file instead
// of running the CLI, and `--root <dir>` writes under another directory.

import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The one origin the local admin-auth CORS admits (`playwright.config.ts`). */
export const LOCAL_APP_ORIGIN = 'http://127.0.0.1:5173';

/**
 * Story 10.4: a VAPID PUBLIC key for local work and the E2E suite, so a
 * device can subscribe on the dev server (the E2E stubs the browser's push).
 * Public by design, and its private half was never kept: nothing can sign a
 * push for it, so it reaches no real device.
 */
export const LOCAL_VAPID_PUBLIC_KEY =
  'BO8VM-jYeQGhMl_-cXpeQll7R16J-dxBA0BgLyaSQbtkHe5omXOEkIGtO8uODlxq2pm20O_bYx4fExhSE-wXTfw';

/**
 * Story 17.3: a fresh invoke secret for the local `remind` (64 hex
 * characters, the shape `INVOKE_SECRET_SHAPE` admits). Never a literal: every
 * stack gets its own, and the E2E arms the local Vault with the value it
 * finds in `supabase/functions/.env` (`e2e/utils/database-helper.ts`).
 *
 * @returns {string}
 */
export function freshInvokeSecret() {
  return randomBytes(32).toString('hex');
}

/**
 * The two files' contents, from the parsed status JSON.
 *
 * @param {Record<string, unknown>} status
 * @param {string} [remindInvokeSecret] `remind`'s invoke secret; fresh unless given (tests only)
 * @returns {{ web: string, functions: string }}
 */
export function renderEnvFiles(status, remindInvokeSecret = freshInvokeSecret()) {
  const apiUrl = required(status, 'API_URL');
  const publishable = required(status, 'PUBLISHABLE_KEY');
  const secret = required(status, 'SECRET_KEY');

  if (!/^https?:\/\//.test(apiUrl)) throw new Error('supabase status: API_URL is not an http(s) URL');
  if (!publishable.startsWith('sb_publishable_')) {
    throw new Error('supabase status: PUBLISHABLE_KEY is not an sb_publishable_ key');
  }
  if (!secret.startsWith('sb_secret_')) {
    throw new Error('supabase status: SECRET_KEY is not an sb_secret_ key');
  }
  if (!/^[A-Za-z0-9_-]{32,}$/.test(remindInvokeSecret)) {
    throw new Error('the remind invoke secret is not at least 32 URL-safe characters');
  }

  return {
    web: [
      `VITE_SUPABASE_URL=${apiUrl}`,
      `VITE_SUPABASE_PUBLISHABLE_KEY=${publishable}`,
      `VITE_VAPID_PUBLIC_KEY=${LOCAL_VAPID_PUBLIC_KEY}`,
      // Story 19.2 (AD-21's third switch): the local stack's door is open
      // (`config.toml`, `seed.sql`), so the dev server and the E2E suite show
      // the signup screens. Never a deployed value: the deploy action's build
      // reads only the checked repository variable.
      'VITE_SIGNUP_ENABLED=true',
      // Story 22.2 (P-7): the contact line's address, a reserved placeholder
      // locally; a deployed build reads the environment's variable only.
      'VITE_CONTACT_EMAIL=kontakt@example.invalid',
      // Story 22.5 (O2): the legal pages' origin, a reserved placeholder
      // locally; a deployed build reads the environment's variable only.
      'VITE_LEGAL_BASE_URL=https://example.invalid',
      '',
    ].join('\n'),
    functions: [
      `SHIFT_SECRET_KEY=${secret}`,
      `SHIFT_PUBLISHABLE_KEY=${publishable}`,
      `SHIFT_ALLOWED_ORIGINS=${LOCAL_APP_ORIGIN}`,
      // Story 17.3: `remind`'s own (AD-17), which the E2E also stores in the
      // local Vault as `remind_invoke_secret`, so the cron's call is proved.
      `REMIND_INVOKE_SECRET=${remindInvokeSecret}`,
      '',
    ].join('\n'),
  };
}

/**
 * @param {Record<string, unknown>} status
 * @param {string} key
 * @returns {string}
 */
function required(status, key) {
  const value = status[key];
  if (typeof value !== 'string' || value.trim() === '') {
    // The key name only: the value, when there is one, is a credential.
    throw new Error(`supabase status: ${key} is missing — is the local stack running (\`supabase start\`)?`);
  }
  return value.trim();
}

/** @param {readonly string[]} argv */
function main(argv) {
  const force = argv.includes('--force');
  const option = (/** @type {string} */ name) => {
    const at = argv.indexOf(name);
    return at === -1 ? undefined : argv[at + 1];
  };
  const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
  const root = option('--root') ?? repoRoot;
  const statusFile = option('--status-file');

  const raw =
    statusFile === undefined
      ? execFileSync('pnpm', ['exec', 'supabase', 'status', '-o', 'json'], {
          cwd: repoRoot,
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'inherit'],
        })
      : readFileSync(statusFile, 'utf8');
  const files = renderEnvFiles(JSON.parse(raw));

  const targets = [
    { path: join(root, 'apps', 'web', '.env.local'), contents: files.web },
    { path: join(root, 'supabase', 'functions', '.env'), contents: files.functions },
  ];

  for (const { path, contents } of targets) {
    if (existsSync(path) && !force) {
      console.warn(`kept ${path} (exists; pass --force to replace it)`);
      continue;
    }
    writeFileSync(path, contents, { mode: 0o600 });
    // `mode` applies only when the file is CREATED; a `--force` over an
    // existing, wider file would otherwise keep its old permissions.
    chmodSync(path, 0o600);
    console.warn(`wrote ${path}`);
  }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2));
}
