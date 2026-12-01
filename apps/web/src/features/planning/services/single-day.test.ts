import { beforeAll, describe, expect, it } from 'vitest';

import { DAN, IVA, TODAY, calendarPersonalAssignmentRow, planningSnapshotOf, statusRow } from '@/features/planning/planning.fixture';
import { draftItemsOf } from '@/features/planning/services/manual-grid';
import {
  DAY_FOLLOWS_TURNUS,
  DAY_INACTIVE,
  DAY_NO_DATE,
  DAY_NO_VALUE,
  DAY_UNCHANGED,
  SINGLE_DAY_CLEAR,
  SINGLE_DAY_OFF,
  SINGLE_DAY_UNCHOSEN,
  singleDayDraftOf,
  singleDayRefusalMessageKey,
} from '@/features/planning/services/single-cell';
import { initLocalization, t } from '@/lib/i18n';

/**
 * STORY 22.3 (UX-DR88; R14): *Pojedinačni dani* — one date of the person's own
 * as the grid's one-cell draft, so its save is 0077's one item.
 */

beforeAll(async () => {
  await initLocalization();
});

describe('Pojedinačni dani', () => {
  it('matrix: a day off is one OFF item', async () => {
    const calendar = await planningSnapshotOf();
    const drafted = singleDayDraftOf(calendar, IVA, '2026-10-05', SINGLE_DAY_OFF);

    expect(drafted.ok).toBe(true);
    if (!drafted.ok) return;
    expect(draftItemsOf(drafted.draft)).toEqual([{ memberId: IVA, date: '2026-10-05', set: { kind: 'OFF' } }]);
  });

  it('a shift is one SHIFT item counted with no team', async () => {
    const calendar = await planningSnapshotOf();
    const drafted = singleDayDraftOf(calendar, IVA, TODAY, DAN);

    expect(drafted.ok && draftItemsOf(drafted.draft)).toEqual([{ memberId: IVA, date: TODAY, set: { kind: 'SHIFT', shiftTypeId: DAN } }]);
  });

  it('matrix: back to the turnus clears a held day, and is nothing to save on a day that holds none', async () => {
    const held = await planningSnapshotOf({ assignments: [calendarPersonalAssignmentRow('pa-iva', IVA, '2026-10-05', 'OFF')] });
    const cleared = singleDayDraftOf(held, IVA, '2026-10-05', SINGLE_DAY_CLEAR);

    expect(cleared.ok && draftItemsOf(cleared.draft)).toEqual([{ memberId: IVA, date: '2026-10-05', clear: true }]);
    expect(singleDayDraftOf(held, IVA, '2026-10-05', SINGLE_DAY_OFF)).toEqual({ ok: false, code: DAY_UNCHANGED });
    expect(singleDayDraftOf(await planningSnapshotOf(), IVA, '2026-10-05', SINGLE_DAY_CLEAR)).toEqual({ ok: false, code: DAY_FOLLOWS_TURNUS });
  });

  it('refuses no date, no value, and a date the person is not active on — nothing chosen for them', async () => {
    const calendar = await planningSnapshotOf({ statuses: [statusRow(IVA, false, '2026-10-15')] });

    expect(singleDayDraftOf(calendar, IVA, '', SINGLE_DAY_OFF)).toEqual({ ok: false, code: DAY_NO_DATE });
    expect(singleDayDraftOf(calendar, IVA, TODAY, SINGLE_DAY_UNCHOSEN)).toEqual({ ok: false, code: DAY_NO_VALUE });
    expect(singleDayDraftOf(calendar, IVA, '2026-10-20', SINGLE_DAY_OFF)).toEqual({ ok: false, code: DAY_INACTIVE });
    expect(singleDayDraftOf(calendar, 'nobody', TODAY, SINGLE_DAY_OFF)).toEqual({ ok: false, code: DAY_INACTIVE });
  });

  it('words every refusal', () => {
    for (const code of [DAY_NO_DATE, DAY_NO_VALUE, DAY_INACTIVE, DAY_UNCHANGED, DAY_FOLLOWS_TURNUS] as const) {
      expect(t(singleDayRefusalMessageKey(code))).not.toBe(singleDayRefusalMessageKey(code));
    }
    expect(t(singleDayRefusalMessageKey(DAY_UNCHANGED))).toBe('Na taj dan to već vrijedi, pa nema što spremiti.');
    // Matrix: *Prema turnusu* on a day holding nothing.
    expect(t(singleDayRefusalMessageKey(DAY_FOLLOWS_TURNUS))).toBe('Taj dan već slijedi turnus.');
  });
});
