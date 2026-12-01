import { beforeAll, describe, expect, it } from 'vitest';

import { ownScheduleWordsOf } from '@/features/calendar/components/calendar-print-header';
import { dayEmptyMessageKey, dayListEmptyMessageKey } from '@/features/calendar/utils/empty-day';
import { NOTE_ADDED, NOTE_OWN, dutyNoteAloneMessageKey } from '@/features/today/services/today-duty';
import { TODAY_UNSCHEDULED, todayMessageKey } from '@/features/today/services/today';
import { initLocalization, t } from '@/lib/i18n';

beforeAll(async () => {
  await initLocalization();
});

describe("a personal account's words name no team (story 22.2, AD-29)", () => {
  it('says an empty day has no shift, never no team; inactive stays inactive', () => {
    expect(dayEmptyMessageKey({ inactive: false }, true)).toBe('kalendar.day.noShift');
    expect(dayEmptyMessageKey({ inactive: true }, true)).toBe('kalendar.day.inactive');
    expect(dayEmptyMessageKey({ inactive: false })).toBe('kalendar.day.noTeam');
    expect(dayListEmptyMessageKey(false, false, true)).toBe('kalendar.noSchedule');
    expect(dayListEmptyMessageKey(true, false, true)).toBe('kalendar.inactive');
    expect(dayListEmptyMessageKey(false, false)).toBe('kalendar.noTeam');
  });

  it('says an unscheduled Danas in its own words', () => {
    expect(todayMessageKey(TODAY_UNSCHEDULED, true)).toBe('danas.unscheduledPersonal');
    expect(todayMessageKey(TODAY_UNSCHEDULED)).toBe('danas.unscheduled');
  });

  it("names a duty's own or added shift without a team", () => {
    expect(dutyNoteAloneMessageKey(NOTE_OWN)).toBe('danas.duty.noteOwnAlone');
    expect(dutyNoteAloneMessageKey(NOTE_ADDED)).toBe('danas.duty.noteAddedAlone');
  });

  it('prints the person alone on Moj raspored', () => {
    expect(ownScheduleWordsOf('Ana', null, true)).toBe(t('print.ownPersonal', { name: 'Ana' }));
    expect(ownScheduleWordsOf('Ana', null)).toBe(t('print.ownNoTeam', { name: 'Ana' }));
    for (const key of ['kalendar.day.noShift', 'kalendar.noSchedule', 'danas.unscheduledPersonal', 'print.ownPersonal'] as const) {
      expect(t(key), key).not.toMatch(/tim|bez tima/iu);
    }
  });
});
