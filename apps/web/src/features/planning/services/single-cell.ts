import { PERSONAL_ASSIGNMENT_OFF, PERSONAL_ASSIGNMENT_SHIFT, activeOn, monthOf } from '@shift/domain';

import type { CalendarSnapshot } from '@/features/calendar/services/snapshot';
import {
  MANUAL_CLEAR,
  NO_DRAFT,
  draftWith,
  type ManualCellRef,
  type ManualDraft,
  type ManualMonth,
  type ManualValue,
} from '@/features/planning/services/manual-grid';
import { isIsoDate } from '@/lib/i18n/format';

/**
 * *DODAJ SMJENU* (story 21.6, epic AC 2 as reinterpreted): one person, one
 * date — the grid's single-cell case. The member page sends the admin to
 * *Ručni raspored* on that member and date ({@link addShiftSearchOf}), and the
 * grid opens its own picker on that one cell ({@link singleCellOf}), so the
 * picker, the check, the erasure confirmation and the write are the grid's,
 * never a copy. PURE, executed by the node suite (AD-15).
 */

/** The cell is in the month: the picker opens on it. */
export const SINGLE_CELL_OPEN = 'open';

/**
 * The member has no day to edit there: no row that month (inactive on every
 * date of it, or unknown), the date not in the month, or the member inactive
 * on that date (R14.3: an assignment there derives nothing). An alert.
 */
export const SINGLE_CELL_NO_ROW = 'noRow';

export type SingleCell =
  | { readonly kind: typeof SINGLE_CELL_OPEN; readonly cell: ManualCellRef }
  | { readonly kind: typeof SINGLE_CELL_NO_ROW };

/** The cell `?osoba=&dan=` names in `month`, or why the picker cannot open on it. */
export function singleCellOf(month: ManualMonth, memberId: string | undefined, date: string): SingleCell {
  const row = memberId === undefined ? undefined : month.rows.find((one) => one.memberId === memberId);

  const cell = row?.cells.find((one) => one.date === date);

  if (row === undefined || cell === undefined || !cell.active) return { kind: SINGLE_CELL_NO_ROW };

  return { kind: SINGLE_CELL_OPEN, cell: { memberId: row.memberId, date } };
}

/** `/rucni-raspored`'s search for one member's date: its month, the member and the day the picker opens on. */
export function addShiftSearchOf(memberId: string, date: string): { readonly mjesec: string; readonly osoba: string; readonly dan: string } {
  return { mjesec: monthOf(date), osoba: memberId, dan: date };
}

// ------------------------------------------------------- *Pojedinačni dani*

/** STORY 22.3: the single day's choice that is a day off (a personal assignment `OFF`). */
export const SINGLE_DAY_OFF = 'OFF';
/** STORY 22.3: the single day's choice that takes the day back to the turnus (the assignment cleared). */
export const SINGLE_DAY_CLEAR = 'CLEAR';
/** Nothing chosen yet (FR-97: nothing is pre-selected). */
export const SINGLE_DAY_UNCHOSEN = '';

/** No date chosen. */
export const DAY_NO_DATE = 'noDate';
/** No value chosen. */
export const DAY_NO_VALUE = 'noValue';
/** The person is not active on that date (R14.3: an assignment there derives nothing). */
export const DAY_INACTIVE = 'inactive';
/** The day already says that: nothing to save. */
export const DAY_UNCHANGED = 'unchanged';
/** *Prema turnusu* on a day that holds nothing of its own: it already follows the turnus. */
export const DAY_FOLLOWS_TURNUS = 'followsTurnus';

export type SingleDayRefusal =
  | typeof DAY_NO_DATE
  | typeof DAY_NO_VALUE
  | typeof DAY_INACTIVE
  | typeof DAY_UNCHANGED
  | typeof DAY_FOLLOWS_TURNUS;

/** The choice as the grid's value: a shift type (counted with no team), a day off, or back to the turnus; `null` for none. */
export function singleDayValueOf(choice: string): ManualValue | null {
  if (choice === SINGLE_DAY_UNCHOSEN) return null;
  if (choice === SINGLE_DAY_OFF) return { kind: PERSONAL_ASSIGNMENT_OFF };
  if (choice === SINGLE_DAY_CLEAR) return { kind: MANUAL_CLEAR };

  return { kind: PERSONAL_ASSIGNMENT_SHIFT, shiftTypeId: choice, teamId: null };
}

/**
 * STORY 22.3 (UX-DR88, AD-24 as amended): *Pojedinačni dani* — one date of the
 * person's own, as the grid's one-cell draft (`draftWith`), so the check, the
 * preview, the erasure confirmation and the write are *Ručni raspored*'s
 * (0077's `save_personal_assignments`), never a second path. A draft equal to
 * what is stored is {@link DAY_UNCHANGED}: nothing is sent.
 */
export function singleDayDraftOf(
  calendar: CalendarSnapshot,
  memberId: string,
  date: string,
  choice: string,
): { readonly ok: true; readonly draft: ManualDraft } | { readonly ok: false; readonly code: SingleDayRefusal } {
  if (!isIsoDate(date)) return { ok: false, code: DAY_NO_DATE };

  const value = singleDayValueOf(choice);

  if (value === null) return { ok: false, code: DAY_NO_VALUE };

  const member = calendar.members.find((candidate) => candidate.id === memberId);

  if (member === undefined || !activeOn(member.statuses, date)) return { ok: false, code: DAY_INACTIVE };

  const draft = draftWith(calendar, NO_DRAFT, [{ memberId, date }], value);

  if (draft.size > 0) return { ok: true, draft };

  return { ok: false, code: value.kind === MANUAL_CLEAR ? DAY_FOLLOWS_TURNUS : DAY_UNCHANGED };
}

/** The alert a single day's refusal says. */
export function singleDayRefusalMessageKey(
  code: SingleDayRefusal,
):
  | 'mojTurnus.day.error.noDate'
  | 'mojTurnus.day.error.noValue'
  | 'mojTurnus.day.error.inactive'
  | 'mojTurnus.day.error.unchanged'
  | 'mojTurnus.day.error.followsTurnus' {
  switch (code) {
    case DAY_NO_DATE:
      return 'mojTurnus.day.error.noDate';
    case DAY_NO_VALUE:
      return 'mojTurnus.day.error.noValue';
    case DAY_INACTIVE:
      return 'mojTurnus.day.error.inactive';
    case DAY_UNCHANGED:
      return 'mojTurnus.day.error.unchanged';
    case DAY_FOLLOWS_TURNUS:
      return 'mojTurnus.day.error.followsTurnus';
  }
}
