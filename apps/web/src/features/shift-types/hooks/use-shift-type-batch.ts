import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { CALENDAR_KEY } from '@/features/calendar/services/snapshot';
import { ROTATION_KEY } from '@/features/rotation/services/list';
import {
  SHIFT_TYPES_LIST_KEY,
  SHIFT_TYPES_READ_TABLE,
  SHIFT_TYPES_TABLE,
  SHIFT_TYPE_VERSIONS_TABLE,
  shiftTypesQueryOptions,
  shiftTypesSubmitTodayOf,
} from '@/features/shift-types/services/list';
import {
  SHIFT_TYPE_WORKING,
  SHIFT_TYPE_WRITE_REFUSED,
  SHIFT_TYPE_WRITE_UNAVAILABLE,
  batchRefusalsOf,
  createShiftTypes,
  shiftTypeKindOf,
  type BatchRefusal,
  type EnteredShiftType,
  type ShiftTypeVersionWriteTable,
  type ShiftTypeWriteFailure,
  type ShiftTypeWriteTable,
} from '@/features/shift-types/services/write';
import { droppedOffline, writesOnline } from '@/lib/offline/use-write-gate';
import { claimedOrganizationOf } from '@/lib/supabase/claims';
import { supabaseClient } from '@/lib/supabase/client';
import { batchNameFieldId } from '@/features/shift-types/utils/element-ids';
import { focusLater } from '@/utils/focus-later';
import { NO_TEXT } from '@/utils/text';

/** What a row of the form holds, as typed. */
export interface BatchRowValues {
  readonly name: string;
  /** Empty until a kind is chosen (FR-97: nothing is pre-selected). */
  readonly kind: string;
  readonly start: string;
  readonly end: string;
}

/** One row of the form: its key is its identity while rows come and go. */
export interface BatchRow extends BatchRowValues {
  readonly key: number;
}

function emptyRow(key: number): BatchRow {
  return { key, name: NO_TEXT, kind: NO_TEXT, start: NO_TEXT, end: NO_TEXT };
}

function enteredOf(row: BatchRow): EnteredShiftType {
  return { name: row.name, kind: shiftTypeKindOf(row.kind), start: row.start, end: row.end };
}

/**
 * STORY 22.3 (UX-DR88, AD-24 as amended; FR-97, P-5): *Moje smjene*'s
 * several-at-once form. Every row starts empty with no kind chosen; one row to
 * start, more on request. *Spremi* refuses every row by the add's own rules
 * first (`batchRefusalsOf`), so nothing is sent while a row would be refused,
 * then sends the shipped add once per row (`createShiftTypes`). Rows that
 * landed leave the form; the row that failed keeps its values and says why.
 * A landed write re-reads the shift types, the rotation builder's snapshot and
 * the calendar (whose types *Moj turnus* offers).
 */
export function useShiftTypeBatch() {
  const queryClient = useQueryClient();
  const read = useQuery(shiftTypesQueryOptions(() => supabaseClient().from(SHIFT_TYPES_READ_TABLE)));
  const snapshot = read.data ?? null;
  const nextKey = useRef(1);
  const working = useRef(false);
  const opener = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<readonly BatchRow[]>([emptyRow(0)]);
  const [refusals, setRefusals] = useState<ReadonlyMap<number, BatchRefusal>>(new Map());
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<ShiftTypeWriteFailure | null>(null);
  const [saved, setSaved] = useState<number | null>(null);
  /** Rows saved before a later row failed, said in the form. */
  const [savedPart, setSavedPart] = useState<number | null>(null);

  function fresh(): BatchRow {
    const key = nextKey.current;
    nextKey.current += 1;

    return emptyRow(key);
  }

  function openForm(): void {
    if (working.current) return;

    setRows([fresh()]);
    setRefusals(new Map());
    setFailure(null);
    setSaved(null);
    setSavedPart(null);
    setOpen(true);
  }

  function closeForm(): void {
    if (working.current) return;

    setOpen(false);
    focusLater([() => opener.current], () => null);
  }

  function setRow(key: number, patch: Partial<BatchRowValues>): void {
    setRefusals((current) => {
      if (!current.has(key)) return current;
      const next = new Map(current);
      next.delete(key);
      return next;
    });
    setFailure(null);
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  function addRow(): void {
    const row = fresh();

    setRows((current) => [...current, row]);
    focusLater([() => document.getElementById(batchNameFieldId(row.key))], () => null);
  }

  function removeRow(key: number): void {
    setRows((current) => (current.length === 1 ? current : current.filter((row) => row.key !== key)));
    setRefusals((current) => {
      const next = new Map(current);
      next.delete(key);
      return next;
    });
  }

  async function submit(): Promise<void> {
    if (working.current || !writesOnline()) return;

    const sent = rows;
    const taken = (snapshot?.types ?? []).filter((type) => !type.archived).map((type) => type.name);
    const local = batchRefusalsOf(sent.map(enteredOf), taken);
    const refused = new Map<number, BatchRefusal>();

    local.forEach((refusal, index) => {
      const row = sent[index];
      if (refusal !== null && row !== undefined) refused.set(row.key, refusal);
    });

    setSaved(null);
    setSavedPart(null);
    setFailure(null);

    if (refused.size > 0) {
      setRefusals(refused);
      const first = sent.find((row) => refused.has(row.key));
      if (first !== undefined) focusLater([() => document.getElementById(batchNameFieldId(first.key))], () => null);

      return;
    }

    working.current = true;
    setPending(true);

    try {
      const client = supabaseClient();
      const { data } = await client.auth.getSession();
      const organization = claimedOrganizationOf(data.session?.access_token);

      if (organization === null) {
        setFailure(SHIFT_TYPE_WRITE_REFUSED);

        return;
      }

      const result = await createShiftTypes(
        {
          types: client.from(SHIFT_TYPES_TABLE) as unknown as ShiftTypeWriteTable,
          versions: client.from(SHIFT_TYPE_VERSIONS_TABLE) as unknown as ShiftTypeVersionWriteTable,
        },
        organization,
        sent.map(enteredOf),
        // Taken again at submit, never the today this screen drew.
        shiftTypesSubmitTodayOf(snapshot),
      );

      if (result.failed === null) {
        setOpen(false);
        setSaved(result.created);
        focusLater([() => opener.current], () => null);
      } else {
        const left = sent.slice(result.created);
        const failedRow = sent[result.failed.index];

        setRows(left.length === 0 ? [fresh()] : left);
        setSavedPart(result.created > 0 ? result.created : null);

        // STORY 8.3b: the connection dropped under the write — the gate's note says why.
        if (droppedOffline(result.failed.code, SHIFT_TYPE_WRITE_UNAVAILABLE)) {
          // Nothing more to say: the offline note is up.
        } else if (failedRow !== undefined && left.includes(failedRow)) {
          setRefusals(new Map([[failedRow.key, result.failed.code]]));
          focusLater([() => document.getElementById(batchNameFieldId(failedRow.key))], () => null);
        } else {
          // The failing row exists (created without its times): said above the rows.
          setFailure(result.failed.code);
        }
      }

      if (!result.refetch) return;

      try {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: SHIFT_TYPES_LIST_KEY }),
          queryClient.invalidateQueries({ queryKey: ROTATION_KEY }),
          queryClient.invalidateQueries({ queryKey: CALENDAR_KEY }),
        ]);
      } catch (cause) {
        console.error(SHIFT_TYPE_WRITE_UNAVAILABLE, cause);
      }
    } catch (cause) {
      console.error(SHIFT_TYPE_WRITE_UNAVAILABLE, cause);
      if (writesOnline()) setFailure(SHIFT_TYPE_WRITE_UNAVAILABLE);
    } finally {
      working.current = false;
      setPending(false);
    }
  }

  return {
    open,
    rows,
    refusals,
    pending,
    failure,
    saved,
    savedPart,
    opener,
    working: (row: BatchRow) => shiftTypeKindOf(row.kind) === SHIFT_TYPE_WORKING,
    openForm,
    closeForm,
    setRow,
    addRow,
    removeRow,
    submit,
  };
}

export type ShiftTypeBatch = ReturnType<typeof useShiftTypeBatch>;
