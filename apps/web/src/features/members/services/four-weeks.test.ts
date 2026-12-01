import { beforeAll, describe, expect, it } from 'vitest';

import {
  CHANGE_SET,
  EMPTY_SCHEDULE_DRAFT,
  FOUR_WEEKS_DAYS,
  NEW_PATTERN,
  PREVIEW_NONE,
  PREVIEW_OFF,
  PREVIEW_SHIFT,
  fourWeeksOf,
  resolvedVersionOf,
  type ScheduleSourceChange,
  type ScheduleSourceDraft,
} from '@/features/members/services/schedule-source';
import { DAN, IVA, NOC, TODAY, calendarPersonalAssignmentRow, planningSnapshotOf } from '@/features/planning/planning.fixture';
import { initLocalization } from '@/lib/i18n';

/**
 * STORY 22.3 (UX-DR88): *Moj turnus*'s four-week preview, derived by the
 * domain from the change applied — the matrix's turnus row: a new pattern
 * 2×A, 2×B from its second day, from *Vrijedi od*, with a single day on top.
 */

beforeAll(async () => {
  await initLocalization();
});

const draft: ScheduleSourceDraft = {
  ...EMPTY_SCHEDULE_DRAFT,
  effectiveFrom: TODAY,
  patternId: NEW_PATTERN,
  rows: [
    { shiftTypeId: DAN, count: '2' },
    { shiftTypeId: NOC, count: '2' },
  ],
  startStep: 1,
};

describe('the first four weeks of a turnus', () => {
  it('walks the pattern from its start step for 28 days, from Vrijedi od', async () => {
    const calendar = await planningSnapshotOf();
    const change: ScheduleSourceChange = { kind: CHANGE_SET, memberId: IVA, resolved: resolvedVersionOf(calendar, draft) };
    const days = fourWeeksOf(calendar, change);

    expect(days).toHaveLength(FOUR_WEEKS_DAYS);
    expect(days[0]?.date).toBe(TODAY);
    expect(days[27]?.date).toBe('2026-10-28');
    // Start step 1 of [A, A, B, B]: A, B, B, A, A, B, B, …
    expect(days.slice(0, 7).map((day) => (day.kind === PREVIEW_SHIFT ? day.shiftTypeId : day.kind))).toEqual([DAN, NOC, NOC, DAN, DAN, NOC, NOC]);
    expect(days.every((day) => !day.assigned)).toBe(true);
  });

  it('draws a single day over the turnus (R14): a day off, marked as one', async () => {
    const calendar = await planningSnapshotOf({ assignments: [calendarPersonalAssignmentRow('pa-iva-off', IVA, '2026-10-03', 'OFF')] });
    const change: ScheduleSourceChange = { kind: CHANGE_SET, memberId: IVA, resolved: resolvedVersionOf(calendar, draft) };
    const days = fourWeeksOf(calendar, change);

    expect(days[2]).toEqual({ date: '2026-10-03', kind: PREVIEW_OFF, assigned: true });
  });

  it('samo ručno: nothing on any day without a single day', async () => {
    const calendar = await planningSnapshotOf();
    const manual = { ...draft, source: 'MANUAL' as const, patternId: null };
    const change: ScheduleSourceChange = { kind: CHANGE_SET, memberId: IVA, resolved: resolvedVersionOf(calendar, manual) };

    expect(fourWeeksOf(calendar, change).every((day) => day.kind === PREVIEW_NONE)).toBe(true);
  });

  it('refuses a member the snapshot does not hold', async () => {
    const calendar = await planningSnapshotOf();
    const change: ScheduleSourceChange = {
      kind: CHANGE_SET,
      memberId: 'nobody',
      resolved: resolvedVersionOf(calendar, draft),
    };

    expect(() => fourWeeksOf(calendar, change)).toThrow(RangeError);
  });
});
