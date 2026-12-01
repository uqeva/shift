import { onlineManager, useQueryClient } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';

import { CALENDAR_KEY, type CalendarSnapshot } from '@/features/calendar/services/snapshot';
import { useErasureConfirmation, type ShownErasures } from '@/features/conflicts/hooks/use-erasure-confirmation';
import type { ErasureReadsHook } from '@/features/conflicts/hooks/use-erasure-reads';
import { CHECK_REFUSED, CHECK_UNAVAILABLE } from '@/features/conflicts/services/erasure-check';
import { MANUAL_STALE, pickableTypesOf, type ManualDraft } from '@/features/planning/services/manual-grid';
import {
  MANUAL_FAILED,
  MANUAL_UNAVAILABLE,
  manualCheckOf,
  manualPreviewKeyOf,
  saveManualSchedule,
  type ManualReady,
  type ManualRefusal,
  type ManualRpc,
} from '@/features/planning/services/manual-save';
import {
  DAY_INACTIVE,
  DAY_NO_DATE,
  SINGLE_DAY_UNCHOSEN,
  singleDayDraftOf,
  type SingleDayRefusal,
} from '@/features/planning/services/single-cell';
import { MEMBERSHIP_WRITE_DEPENDENTS, refreshAfterWrite } from '@/features/teams/services/dependents';
import { writesOnline } from '@/lib/offline/use-write-gate';
import { supabaseClient } from '@/lib/supabase/client';
import { focusLater } from '@/utils/focus-later';
import { NO_TEXT } from '@/utils/text';

/** What *Pojedinačni dani* reads of its page: the person, the calendar it observes and the fresh reads every check stands on. */
export interface SingleDayScreen {
  /** The person's member id, or `null` before the calendar is read. */
  readonly memberId: string | null;
  readonly calendarSnapshot: CalendarSnapshot | null;
  readonly readErasures: ErasureReadsHook;
}

/**
 * STORY 22.3 (UX-DR88, AD-24 as amended; R14): *Pojedinačni dani* — one date
 * of the person's own set to a shift, a day off, or back to the turnus. Built
 * as *Ručni raspored*'s save (`useManualSchedule`): a one-cell draft
 * (`singleDayDraftOf`), the fresh check on *Dalje* and again on *Spremi*
 * (`manualCheckOf`; a preview that changed since it was shown is shown again,
 * never written unseen), the shared erasure confirmation (AD-5), the offline
 * gate, one call to 0077 (`saveManualSchedule`), and the calendar and its
 * dependents re-read after it. Nothing is pre-chosen: the date and the value
 * start empty.
 */
export function useSingleDay({ memberId, calendarSnapshot, readErasures }: SingleDayScreen) {
  const queryClient = useQueryClient();
  const working = useRef(false);
  const opener = useRef<HTMLButtonElement>(null);
  const dateField = useRef<HTMLInputElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);
  const erasuresSave = useRef<HTMLButtonElement>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [date, setDate] = useState<string>(NO_TEXT);
  const [choice, setChoice] = useState<string>(SINGLE_DAY_UNCHOSEN);
  const [pending, setPending] = useState(false);
  const [refusal, setRefusal] = useState<SingleDayRefusal | ManualRefusal | null>(null);
  const [unchecked, setUnchecked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [checked, setChecked] = useState<ManualReady | null>(null);
  const erasures = useErasureConfirmation<ManualDraft>(pending, () => opener.current);
  const types = useMemo(() => (calendarSnapshot === null ? [] : pickableTypesOf(calendarSnapshot)), [calendarSnapshot]);

  /** *Promijeni dan*: the form as it was left — after a refused or stale save the day is still there; empty after a landed one. */
  function openForm(): void {
    if (working.current) return;

    setRefusal(null);
    setUnchecked(false);
    setSaved(false);
    setFormOpen(true);
  }

  function closeForm(): void {
    if (working.current) return;

    setFormOpen(false);
    setRefusal(null);
    setUnchecked(false);
    focusLater([() => opener.current], () => null);
  }

  function chooseDate(next: string): void {
    setRefusal(null);
    setUnchecked(false);
    setDate(next);
  }

  function choose(next: string): void {
    setRefusal(null);
    setUnchecked(false);
    setChoice(next);
  }

  /** Runs `step` under the one latch, pending while it does. */
  async function latched(step: () => Promise<void>): Promise<void> {
    if (working.current || !writesOnline()) return;

    working.current = true;
    setPending(true);

    try {
      await step();
    } catch (cause) {
      console.error(MANUAL_UNAVAILABLE, cause);
      setChecked(null);
      setRefusal(MANUAL_FAILED);
    } finally {
      working.current = false;
      setPending(false);
    }
  }

  /** The fresh check of `draft`: a refusal or an unavailable check said where it was asked, else what to show. */
  async function check(draft: ManualDraft): Promise<ManualReady | null> {
    const result = await manualCheckOf(readErasures.readAndShare, draft, onlineManager.isOnline());

    if (result.kind === CHECK_UNAVAILABLE) {
      setUnchecked(true);

      return null;
    }

    if (result.kind === CHECK_REFUSED) {
      setRefusal(result.code);
      if (refusalIsStale(result.code)) await rereadCalendar();

      return null;
    }

    return result;
  }

  /** *Dalje*: the day as a draft against the calendar shown, checked afresh, then *Što se mijenja*. */
  function next(): Promise<void> {
    return latched(async () => {
      setRefusal(null);
      setUnchecked(false);

      if (calendarSnapshot === null || memberId === null) {
        setUnchecked(true);

        return;
      }

      const drafted = singleDayDraftOf(calendarSnapshot, memberId, date, choice);

      if (!drafted.ok) {
        setRefusal(drafted.code);
        focusLater([() => (drafted.code === DAY_NO_DATE || drafted.code === DAY_INACTIVE ? dateField.current : nextButton.current)], () => null);

        return;
      }

      const ready = await check(drafted.draft);

      if (ready === null) {
        focusLater([() => nextButton.current], () => null);

        return;
      }

      setFormOpen(false);
      setChecked(ready);
    });
  }

  async function rereadCalendar(): Promise<void> {
    try {
      await queryClient.invalidateQueries({ queryKey: CALENDAR_KEY });
    } catch (cause) {
      console.error(MANUAL_UNAVAILABLE, cause);
    }
  }

  /** THE WRITE: one call with the draft the check stood on. */
  async function write(sent: ManualDraft): Promise<void> {
    const outcome = await saveManualSchedule(supabaseClient() as unknown as ManualRpc, sent);

    if (outcome.ok) {
      setSaved(true);
      setDate(NO_TEXT);
      setChoice(SINGLE_DAY_UNCHOSEN);
    } else {
      setRefusal(outcome.code);
    }

    focusLater([() => opener.current], () => null);

    try {
      await refreshAfterWrite(queryClient, CALENDAR_KEY, MEMBERSHIP_WRITE_DEPENDENTS);
    } catch (cause) {
      console.error(MANUAL_UNAVAILABLE, cause);
    }
  }

  /** *Što se mijenja*'s *Spremi*: checked afresh; the write at once, the changed preview again, or the erasures to confirm. */
  function confirm(): Promise<void> {
    const shown = checked;

    if (shown === null) return Promise.resolve();

    return latched(async () => {
      const ready = await check(shown.draft);

      setChecked(null);

      if (ready === null) {
        focusLater([() => opener.current], () => null);

        return;
      }

      // THE PREVIEW CHANGED SINCE IT WAS SHOWN: the new one is shown first.
      if (manualPreviewKeyOf(ready) !== manualPreviewKeyOf(shown)) setChecked(ready);
      else if (ready.rows.length > 0) erasures.show(ready.rows, ready.draft);
      else await write(ready.draft);
    });
  }

  /** *Natrag na uređivanje*: back to the form, the day as it was. */
  function closePreview(): void {
    if (working.current) return;

    setChecked(null);
    setFormOpen(true);
  }

  /** The erasure confirmation's save: checked afresh, followed through the one order. */
  function confirmErasures(shown: ShownErasures<ManualDraft>): Promise<void> {
    if (!erasures.confirmed) return Promise.resolve();

    return latched(async () => {
      const result = await manualCheckOf(readErasures.readAndShare, shown.subject, onlineManager.isOnline());

      await erasures.follow(shown, result, {
        unavailable: () => {
          erasures.drop();
          setUnchecked(true);
        },
        refused: ({ code }) => {
          erasures.drop();
          setRefusal(code);
        },
        subjectOf: (ready) => ready.draft,
        write: async (_ready, subject) => {
          erasures.drop();
          await write(subject);
        },
      });
    });
  }

  return {
    types,
    formOpen,
    date,
    choice,
    pending,
    refusal,
    unchecked,
    saved,
    checked,
    erasures,
    opener,
    dateField,
    nextButton,
    confirmButton,
    erasuresSave,
    openForm,
    closeForm,
    chooseDate,
    choose,
    next,
    confirm,
    closePreview,
    confirmErasures,
  };
}

/** A refusal that means the screen is behind: the calendar is read again. */
function refusalIsStale(code: ManualRefusal): boolean {
  return code === MANUAL_STALE;
}

export type SingleDay = ReturnType<typeof useSingleDay>;
