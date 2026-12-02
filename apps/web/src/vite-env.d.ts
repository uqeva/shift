/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

/**
 * The build-time environment contract (AD-17). Cloudflare Pages supplies these
 * per environment; see DEPLOY.md. The secret key (`sb_secret_*`) is absent by
 * design — it exists only in the Edge Functions' environment.
 */
interface ImportMetaEnv {
  /** Supabase project URL for this environment. */
  readonly VITE_SUPABASE_URL: string;
  /** Publishable key only — must match `sb_publishable_*`. */
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string;
  /**
   * Story 10.4 (AD-17, amended): the VAPID PUBLIC key, unpadded base64url,
   * that a device subscribes to push under. Public by design; the private key
   * exists only in `notify`'s environment. Absent, push cannot be turned on.
   */
  readonly VITE_VAPID_PUBLIC_KEY?: string;
  /**
   * Story 19.2 (AD-21's third switch): exactly `true` renders `/registracija`,
   * *Prijava*'s link to it and `/zaboravljena-lozinka`. Cosmetic, not a
   * control; `scripts/ci/require-config.mjs` refused it for production until
   * story 20.10 (the founder's go, DEPLOY.md §9.15).
   */
  readonly VITE_SIGNUP_ENABLED?: string;
  /**
   * Story 22.2 (AD-29, P-7): the platform's contact address, a `mailto:` for
   * *Za tvrtke i organizacije: javi nam se*. Never committed; refused for
   * production when missing or a placeholder (`require-config.mjs`). Unset,
   * the line is plain text.
   */
  readonly VITE_CONTACT_EMAIL?: string;
  /**
   * Story 22.5 (AD-28 as amended, O2): the public page's canonical origin,
   * which serves `/uvjeti-koristenja` and `/privatnost`, linked under the
   * signup form. Never committed; `require-config.mjs` refuses
   * `VITE_SIGNUP_ENABLED` for any environment without a valid one. Unset, the
   * sentence is plain text.
   */
  readonly VITE_LEGAL_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
