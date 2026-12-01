import { describe, expect, it } from 'vitest';

import {
  personalCardOf,
  personalFactsOf,
  personalReadsWantedOf,
  progressReadsEnabledOf,
  type CardConditions,
} from '@/features/onboarding/services/progress';

/**
 * STORY 22.3 (AD-24 as amended, UX-DR88): a personal account's progress — two
 * facts, a working shift type not archived and a schedule version of the
 * person — and *Upiši svoj turnus* on *Danas* until both exist or it is hidden.
 */

const PERSONAL: CardConditions = { admin: true, foundedBySignup: true, dismissed: false, personal: true };
const WORKING = { archived: false, isWorking: true };
const NONWORKING = { archived: false, isWorking: false };

describe('the personal facts', () => {
  it('counts working types not archived and the person’s versions; a missing read is null', () => {
    expect(personalFactsOf({ shiftTypes: [WORKING, NONWORKING, { archived: true, isWorking: true }], scheduleVersions: [{}] })).toEqual({
      workingTypes: 1,
      scheduleVersions: 1,
    });
    expect(personalFactsOf({ shiftTypes: undefined, scheduleVersions: undefined })).toEqual({ workingTypes: null, scheduleVersions: null });
  });
});

describe('Upiši svoj turnus on Danas', () => {
  it('matrix: no working type or no version — the card says which', () => {
    expect(personalCardOf(PERSONAL, { workingTypes: 0, scheduleVersions: 0 })).toEqual({ shiftTypesLeft: true, turnusLeft: true });
    expect(personalCardOf(PERSONAL, { workingTypes: 2, scheduleVersions: 0 })).toEqual({ shiftTypesLeft: false, turnusLeft: true });
    // A non-working type alone is no working type: the shifts are still to set.
    expect(personalCardOf(PERSONAL, personalFactsOf({ shiftTypes: [NONWORKING], scheduleVersions: [{}] }))).toEqual({
      shiftTypesLeft: true,
      turnusLeft: false,
    });
  });

  it('is gone once both exist, dismissed, for an organization, a non-admin, or while a read is missing', () => {
    const missing = { workingTypes: 0, scheduleVersions: 0 };

    expect(personalCardOf(PERSONAL, { workingTypes: 1, scheduleVersions: 1 })).toBeNull();
    expect(personalCardOf({ ...PERSONAL, dismissed: true }, missing)).toBeNull();
    expect(personalCardOf({ ...PERSONAL, dismissed: null }, missing)).toBeNull();
    expect(personalCardOf({ ...PERSONAL, personal: false }, missing)).toBeNull();
    expect(personalCardOf({ ...PERSONAL, admin: false }, missing)).toBeNull();
    expect(personalCardOf(PERSONAL, { workingTypes: null, scheduleVersions: 0 })).toBeNull();
    expect(personalCardOf(PERSONAL, { workingTypes: 0, scheduleVersions: null })).toBeNull();
  });

  it('is drawn whatever founded it (`personal`, not only `founded_by`), and makes only its two reads', () => {
    expect(personalReadsWantedOf({ ...PERSONAL, foundedBySignup: false })).toBe(true);
    expect(personalReadsWantedOf({ ...PERSONAL, dismissed: true })).toBe(false);
    // The organization's five reads never run for a personal account, for the card or the frame.
    expect(progressReadsEnabledOf(true, PERSONAL)).toBe(false);
    expect(progressReadsEnabledOf(false, PERSONAL)).toBe(false);
    // An organization's are as before.
    expect(progressReadsEnabledOf(true, { ...PERSONAL, personal: false })).toBe(true);
  });
});
