import { useNavigate, useRouter } from '@tanstack/react-router';
import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { flushSync } from 'react-dom';

import {
  AFTER_NAVIGATE,
  AFTER_SIGN_OUT,
  CREATE_FIELD_IDS,
  CREATE_UNAVAILABLE,
  NOTHING_CHOSEN,
  NOTHING_TYPED,
  ORGANIZATION_CREATED,
  ORGANIZATION_INPUT_INVALID,
  ORGANIZATION_NOT_CREATABLE,
  ORGANIZATION_TIMEZONE_UNKNOWN,
  afterCreateMessageKey,
  afterCreateOf,
  browserZones,
  createFailureMessageKey,
  createOrganization,
  deviceZoneOf,
  organizationRefusalsOf,
  refreshedDestination,
  zoneChoicesOf,
  type OrganizationForm,
  type OrganizationRefusal,
} from '@/features/auth/services/create-organization';
import { SIGNED_IN_HOME, knownPathOf, returnTargetOf } from '@/features/auth/services/return-target';
import { localSessionEnd } from '@/features/auth/services/sign-out';
import { writesOnline } from '@/lib/offline/use-write-gate';
import { supabaseClient } from '@/lib/supabase/client';
import { pageSignOutFallback } from '@/lib/supabase/local-sign-out';

/** What the form's failure notice can say: the definer's failures and the way on (review of 19.3). */
type CreateFailureKey = NonNullable<ReturnType<typeof createFailureMessageKey>> | ReturnType<typeof afterCreateMessageKey>;

/**
 * Step 1's state (story 19.3, UX-DR66, AD-23; personal since story 22.1,
 * UX-DR86): every field starts empty and nothing is selected. The person's
 * name, the zone (proposed from the device, confirmed or another chosen,
 * D11), the leave year start and the leave days. A refusal on the page sends
 * nothing (D10).
 *
 * The answers: `ORGANIZATION_CREATED` and `ORGANIZATION_NOT_CREATABLE` both
 * refresh the session (retried once) and then do what `afterCreateOf` says
 * (review of 19.3): a claimed session goes to the return target the app's
 * guard carried (D7), else *Moj turnus* after a founding (story 22.3, AD-24 as
 * amended) or *Danas* for an account that already had its row; a claimless username identity is signed out on
 * the device; a session still without a claim stays here with a neutral
 * notice, never an error screen and never a silent bounce. After a creation
 * the notice never says it was not created, and a second press only routes.
 * `ORGANIZATION_TIMEZONE_UNKNOWN` reopens the zone list; `TRY_LATER`
 * keeps every value.
 */
export function useCreateOrganization(povratak: string | undefined) {
  const navigate = useNavigate();
  const router = useRouter();
  const [proposedZone] = useState(() => deviceZoneOf());
  const [timezone, setTimezone] = useState<string | null>(null);
  const [choosingZone, setChoosingZone] = useState(proposedZone === null);
  const zones = useMemo(() => zoneChoicesOf(browserZones(), proposedZone), [proposedZone]);
  const [zoneRefused, setZoneRefused] = useState(false);
  const [leaveDay, setLeaveDay] = useState(NOTHING_CHOSEN);
  const [leaveMonth, setLeaveMonth] = useState(NOTHING_CHOSEN);
  const [adminName, setAdminName] = useState(NOTHING_TYPED);
  const [allowance, setAllowance] = useState(NOTHING_TYPED);
  const [refusals, setRefusals] = useState<readonly OrganizationRefusal[]>([]);
  const [failure, setFailure] = useState<CreateFailureKey | null>(null);
  // The organization exists: a second press only routes (review of 19.3).
  const created = useRef(false);
  const [pending, setPending] = useState(false);
  const sending = useRef(false);

  function confirmZone(): void {
    setTimezone(proposedZone);
  }

  function chooseOtherZone(): void {
    setChoosingZone(true);
    setTimezone(null);
  }

  function zoneChosen(event: ChangeEvent<HTMLSelectElement>): void {
    const { value } = event.target;
    setZoneRefused(false);
    setTimezone(value === NOTHING_CHOSEN ? null : value);
  }

  async function route(code: typeof ORGANIZATION_CREATED | typeof ORGANIZATION_NOT_CREATABLE): Promise<void> {
    try {
      // Inside the `try` (review 2 of 19.3): a client that cannot be made
      // ends in the notice, never in an unhandled rejection.
      const next = afterCreateOf(code, await refreshedDestination(supabaseClient().auth));

      if (next.kind === AFTER_NAVIGATE) {
        // STORY 22.3 (AD-24 as amended): `create_organization` founds a
        // personal account only (22.1), so a founding with no return target
        // lands on *Moj turnus*, decided from the answer, never from a read of
        // the account's kind that may not be there yet. An account that
        // already had its row (`ORGANIZATION_NOT_CREATABLE`) may be an
        // organization's: *Danas*, as before. A carried target still wins
        // (D7); one the validator refuses counts as none (review 1 of 19.4).
        const target = returnTargetOf(povratak, knownPathOf(router));
        if (target !== SIGNED_IN_HOME) await navigate({ href: target, replace: true });
        else if (code === ORGANIZATION_CREATED) await navigate({ to: '/moj-turnus', replace: true });
        else await navigate({ to: '/danas', replace: true });

        return;
      }
      if (next.kind === AFTER_SIGN_OUT) {
        await localSessionEnd(() => supabaseClient().auth, pageSignOutFallback)();
        await navigate({ to: '/prijava', replace: true });

        return;
      }
      setFailure(next.key);
    } catch (cause) {
      // The way on failed; after a creation, never "not created".
      console.error(CREATE_UNAVAILABLE, cause);
      setFailure(afterCreateMessageKey(code));
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    if (sending.current || !writesOnline()) return;

    if (created.current) {
      sending.current = true;
      setPending(true);
      setFailure(null);
      try {
        await route(ORGANIZATION_CREATED);
      } finally {
        sending.current = false;
        setPending(false);
      }

      return;
    }

    const form: OrganizationForm = { timezone, leaveDay, leaveMonth, adminName, allowance };
    const found = organizationRefusalsOf(form);

    flushSync(() => {
      setRefusals(found);
      setFailure(null);
      setZoneRefused(false);
    });

    const first = found[0];
    if (first !== undefined) {
      document.getElementById(CREATE_FIELD_IDS[first])?.focus();

      return;
    }

    sending.current = true;
    setPending(true);

    try {
      const outcome = await createOrganization({ rpc: (fn, args) => supabaseClient().rpc(fn, args) }, form);

      if (outcome.code === ORGANIZATION_CREATED) created.current = true;
      if (outcome.code === ORGANIZATION_CREATED || outcome.code === ORGANIZATION_NOT_CREATABLE) {
        await route(outcome.code);

        return;
      }

      flushSync(() => {
        if (outcome.code === ORGANIZATION_INPUT_INVALID) setRefusals([outcome.refusal]);
        else {
          if (outcome.code === ORGANIZATION_TIMEZONE_UNKNOWN) {
            setZoneRefused(true);
            setChoosingZone(true);
            setTimezone(null);
          }
          setFailure(createFailureMessageKey(outcome));
        }
      });
      if (outcome.code === ORGANIZATION_INPUT_INVALID) document.getElementById(CREATE_FIELD_IDS[outcome.refusal])?.focus();
      if (outcome.code === ORGANIZATION_TIMEZONE_UNKNOWN) document.getElementById(CREATE_FIELD_IDS.TIMEZONE_UNCONFIRMED)?.focus();
    } catch (cause) {
      console.error(CREATE_UNAVAILABLE, cause);
      setFailure(afterCreateMessageKey(created.current ? ORGANIZATION_CREATED : ORGANIZATION_NOT_CREATABLE));
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  return {
    proposedZone,
    timezone,
    choosingZone,
    zones,
    leaveDay,
    leaveMonth,
    adminName,
    allowance,
    refusals,
    zoneRefused,
    failure,
    pending,
    confirmZone,
    chooseOtherZone,
    zoneChosen,
    leaveDayChosen: (event: ChangeEvent<HTMLSelectElement>) => {
      setLeaveDay(event.target.value);
    },
    leaveMonthChosen: (event: ChangeEvent<HTMLSelectElement>) => {
      setLeaveMonth(event.target.value);
    },
    adminNameInput: (event: ChangeEvent<HTMLInputElement>) => {
      setAdminName(event.target.value);
    },
    allowanceInput: (event: ChangeEvent<HTMLInputElement>) => {
      setAllowance(event.target.value);
    },
    submit,
  };
}

export type CreateOrganizationScreenState = ReturnType<typeof useCreateOrganization>;
