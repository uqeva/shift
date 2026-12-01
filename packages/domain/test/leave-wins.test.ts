import { describe, expect, it } from 'vitest';

import {
  LEAVE_HALF_FIRST,
  SCHEDULE_SOURCE_MANUAL,
  SCHEDULE_SOURCE_PERSONAL,
  atWorkShiftsOf,
  collisionKeyOf,
  collisionsOf,
  erasedCollisionsOf,
  leaveCostOf,
  leaveWinsKeysOf,
  memberHoursOfMonth,
  unresolvedCollisionsOf,
  type CollisionInput,
  type CollisionLeaveRecord,
  type CollisionResolution,
  type MemberHoursInput,
  type RosterMember,
  type ScheduleVersion,
} from '../src/index.js';
import { PARITY_FIXTURES, PARITY_WINDOW, inputsOf } from '../parity/fixtures.js';
import { FIXTURES, collisionInputOf, derivedFiguresOf, digestOf, plannedMembersOf, type Fixture, type Organization } from './derivation.js';
import { PILOT_HOUR_BANDS, PILOT_ROTATION_STEPS, PILOT_SHIFT_TYPES, PILOT_SHIFT_TYPE_VERSIONS } from './fixtures.js';

/**
 * STORY 22.4 — in a personal account, leave always wins (R17; AD-29). Every
 * collision of a personal account reads as resolved by Accept as Uncovered,
 * by derivation; nothing is stored. THE GUARD (R17.3): with `personal`
 * absent or false, every figure is what it was before.
 */

/** Every third collision resolved: a guard whose filter drops something. */
function resolutionsOf(input: CollisionInput): readonly CollisionResolution[] {
  return collisionsOf(input)
    .filter((_, index) => index % 3 === 0)
    .map(({ memberId, date, teamId }) => ({ memberId, date, teamId }));
}

/**
 * {@link derivedFiguresOf} over {@link plannedMembersOf}, plus the one filter
 * with resolutions and the erasure diff of deactivating the second team's
 * member 4 from 2026-03-28 (which ends their leave's collisions).
 */
function guardedFiguresOf(fixture: Fixture, personal?: boolean) {
  const members = plannedMembersOf(fixture);
  const organization: Organization = personal === undefined ? { fixture, members } : { fixture, members, personal };
  const input = collisionInputOf(organization);
  const [, b] = fixture.teams;
  const after: CollisionInput = {
    ...input,
    members: members.map((member): RosterMember =>
      member.id === `${b!.id}-4` ? { ...member, statuses: [{ active: false, effectiveFrom: '2026-03-28' }] } : member,
    ),
  };
  // The resolutions are an organization's, whatever `personal` says, so the three sides resolve the same keys.
  const resolutions = resolutionsOf(collisionInputOf({ fixture, members }));
  return {
    derived: derivedFiguresOf(organization),
    unresolved: unresolvedCollisionsOf(collisionsOf(input), resolutions),
    erased: erasedCollisionsOf(input, after, resolutions, '2026-03-20'),
  };
}

/**
 * The digests of {@link guardedFiguresOf} for each fixture, computed on the
 * engine BEFORE R17 existed (commit c27102e6, the base of story 22.4), with
 * no `personal` at all. A change that moves any figure of an organization
 * changes a digest.
 */
const BEFORE_LEAVE_WINS: Readonly<Record<string, string>> = {
  pilot: '148426e764f58714a6b56e643e59e412843dc8f5d1144b120d1fee11692996db',
  'UJ-5': 'e7334d330233f0d89c3a8c8fa57e0f4a6f63cf77400b56a4eb34f99207001a13',
};

describe('R17.3 — an organization that is not personal derives exactly as before', () => {
  for (const fixture of FIXTURES) {
    it(`${fixture.name}: every figure, the unresolved filter and the erasure diff digest as before, with \`personal\` absent or false`, () => {
      const absent = guardedFiguresOf(fixture);
      // Non-vacuous: collisions exist, the filter drops some and the diff erases some.
      expect(absent.derived.collisions.length).toBeGreaterThan(absent.unresolved.length);
      expect(absent.unresolved.length).toBeGreaterThan(0);
      expect(absent.erased.length).toBeGreaterThan(0);
      expect(digestOf(absent)).toBe(BEFORE_LEAVE_WINS[fixture.name]);
      expect(digestOf(guardedFiguresOf(fixture, false))).toBe(BEFORE_LEAVE_WINS[fixture.name]);
    });
  }

  it('adds no key at all to an organization\'s collision, not even `undefined`', () => {
    for (const fixture of FIXTURES) {
      for (const collision of collisionsOf(collisionInputOf({ fixture, members: plannedMembersOf(fixture), personal: false }))) {
        expect(Object.hasOwn(collision, 'leaveWins')).toBe(false);
      }
    }
  });

  it('leaves an organization\'s filter returning the very list it was given when nothing is resolved', () => {
    const collisions = collisionsOf(collisionInputOf({ fixture: FIXTURES[0]!, members: plannedMembersOf(FIXTURES[0]!) }));
    expect(unresolvedCollisionsOf(collisions, [])).toBe(collisions);
    expect(leaveWinsKeysOf(collisions)).toEqual([]);
  });
});

describe('R17.1 — the guard is not vacuous: in a personal account every collision is resolved by derivation', () => {
  for (const fixture of FIXTURES) {
    it(`${fixture.name}: every collision carries \`leaveWins\`, none is unresolved and none is erased`, () => {
      const figures = guardedFiguresOf(fixture, true);
      expect(digestOf(figures)).not.toBe(BEFORE_LEAVE_WINS[fixture.name]);
      expect(figures.derived.collisions.length).toBeGreaterThan(0);
      expect(figures.derived.collisions.every((collision) => collision.leaveWins === true)).toBe(true);
      expect(figures.unresolved).toEqual([]);
      expect(figures.erased).toEqual([]);
      // The same collisions, keys and order as an organization's: only the mark differs.
      const organization = guardedFiguresOf(fixture);
      expect(figures.derived.collisions.map(({ leaveWins: _mark, ...collision }) => collision)).toEqual(organization.derived.collisions);
      expect(leaveWinsKeysOf(figures.derived.collisions)).toEqual(
        organization.derived.collisions.map(({ memberId, date, teamId }) => ({ memberId, date, teamId })),
      );
      // Everything else (schedules, rosters, hours, leave cost, staffing) is as an organization's.
      const { collisions: _personal, ...rest } = figures.derived;
      const { collisions: _organization, ...organizationRest } = organization.derived;
      expect(digestOf(rest)).toBe(digestOf(organizationRest));
    });
  }
});

/**
 * A personal account: one member, its own Admin, on no team, on its own
 * rotation (the pilot's Dan, Noć, Slobodno, Slobodno) from Monday 2026-03-02,
 * so 03-06 is a Dan and 03-07 a Noć.
 */
const ME = 'me';
const ROTATION: ScheduleVersion = {
  effectiveFrom: '2026-03-02',
  source: SCHEDULE_SOURCE_PERSONAL,
  patternId: 'pilot-rotation',
  offsetStepId: 'pilot-step-0',
};
const MANUAL: ScheduleVersion = { effectiveFrom: '2026-03-02', source: SCHEDULE_SOURCE_MANUAL, patternId: null, offsetStepId: null };
const LEAVE = { id: 'leave', memberId: ME, from: '2026-03-06', to: '2026-03-07' };

function meWith(versions: readonly ScheduleVersion[]): RosterMember {
  return { id: ME, memberships: [], statuses: [], scheduleVersions: versions };
}

function inputOf(versions: readonly ScheduleVersion[], personal?: boolean): CollisionInput {
  return {
    assignments: [],
    steps: PILOT_ROTATION_STEPS,
    overrides: [],
    members: [meWith(versions)],
    rosterOverrides: [],
    workingShiftTypeIds: ['pilot-dan', 'pilot-noc'],
    leaveRecords: [LEAVE],
    ...(personal === undefined ? {} : { personal }),
  };
}

function hoursOf(input: CollisionInput, leaveShifts: MemberHoursInput['leaveShifts']) {
  const member = input.members[0]!;
  return memberHoursOfMonth(
    {
      ...input,
      memberId: ME,
      memberships: member.memberships,
      statuses: member.statuses,
      scheduleVersions: member.scheduleVersions,
      bands: PILOT_HOUR_BANDS,
      shiftTypes: PILOT_SHIFT_TYPES.map((type) => ({
        type,
        versions: PILOT_SHIFT_TYPE_VERSIONS.filter((version) => version.shiftTypeId === type.id),
      })),
      ...(leaveShifts === undefined ? {} : { leaveShifts }),
    },
    '2026-03',
  );
}

describe('R17.1 — a leave over the person\'s own shift', () => {
  const input = inputOf([ROTATION], true);
  const collisions = collisionsOf(input);

  it('is a collision the leave wins: listed and counted nowhere', () => {
    expect(collisions).toEqual([
      { memberId: ME, date: '2026-03-06', teamId: null, shiftTypeId: 'pilot-dan', leaveRecordId: 'leave', leaveWins: true },
      { memberId: ME, date: '2026-03-07', teamId: null, shiftTypeId: 'pilot-noc', leaveRecordId: 'leave', leaveWins: true },
    ]);
    expect(unresolvedCollisionsOf(collisions, [])).toEqual([]);
    // An organization's same leave is two open conflicts (R6.3).
    expect(unresolvedCollisionsOf(collisionsOf(inputOf([ROTATION])), [])).toHaveLength(2);
  });

  it('leaves the band hours, the total and the shift count, and counts in leave, as an accepted one does', () => {
    const worked = hoursOf(input, undefined);
    const won = hoursOf(input, leaveWinsKeysOf(collisions));
    expect(won.leaveMinutes).toBe(2 * 12 * 60);
    expect(won.totalMinutes).toBe(worked.totalMinutes - 2 * 12 * 60);
    expect(won.shiftCount).toBe(worked.shiftCount - 2);
    // Exactly what the stored Accept as Uncovered of both keys gives.
    expect(won).toEqual(hoursOf(input, [{ date: '2026-03-06', teamId: null }, { date: '2026-03-07', teamId: null }]));
  });

  it('costs its two leave days, as any record over two working shifts does (R4.10)', () => {
    const member = input.members[0]!;
    const schedule = { ...input, memberId: ME, memberships: member.memberships, statuses: member.statuses, scheduleVersions: member.scheduleVersions };
    expect(leaveCostOf(schedule, LEAVE.from, LEAVE.to)).toBe(2);
  });

  it('is still resolved, and still leave, when a stored resolution matches its key too', () => {
    const stored = [{ memberId: ME, date: '2026-03-06', teamId: null }];
    expect(unresolvedCollisionsOf(collisions, stored)).toEqual([]);
    expect(leaveWinsKeysOf(collisions).map(collisionKeyOf)).toContain(collisionKeyOf(stored[0]!));
  });
});

describe('R17.1 — a half day over the person\'s own shift (review 1)', () => {
  it('wins only its half: the worked half stays in the hours and at work, as an accepted half day does', () => {
    const half: CollisionLeaveRecord = { id: 'half', memberId: ME, from: '2026-03-06', to: '2026-03-06', half: LEAVE_HALF_FIRST };
    const input: CollisionInput = { ...inputOf([ROTATION], true), leaveRecords: [half] };
    const collisions = collisionsOf(input);
    expect(collisions.map((collision) => [collision.date, collision.leaveWins])).toEqual([['2026-03-06', true]]);
    expect(unresolvedCollisionsOf(collisions, [])).toEqual([]);

    const member = input.members[0]!;
    const hours = memberHoursOfMonth(
      {
        ...input,
        memberId: ME,
        memberships: member.memberships,
        statuses: member.statuses,
        scheduleVersions: member.scheduleVersions,
        bands: PILOT_HOUR_BANDS,
        shiftTypes: PILOT_SHIFT_TYPES.map((type) => ({
          type,
          versions: PILOT_SHIFT_TYPE_VERSIONS.filter((version) => version.shiftTypeId === type.id),
        })),
        leaveShifts: leaveWinsKeysOf(collisions),
        halfDays: [{ date: '2026-03-06', half: LEAVE_HALF_FIRST }],
      },
      '2026-03',
    );
    const worked = hoursOf(inputOf([ROTATION], true), undefined);
    // The Dan of 12 h: 6 h worked, 6 h leave (R4.12), whatever the resolution.
    expect(hours.leaveMinutes).toBe(6 * 60);
    expect(hours.totalMinutes).toBe(worked.totalMinutes - 6 * 60);

    // R12.2 keeps the worked half at work, so the feed and reminders agree with the hours.
    const atWork = atWorkShiftsOf(
      {
        organizationId: 'me-account',
        timeZone: 'Europe/Zagreb',
        memberId: ME,
        teams: [],
        shiftTypes: PILOT_SHIFT_TYPES.map((type) => ({
          type,
          versions: PILOT_SHIFT_TYPE_VERSIONS.filter((version) => version.shiftTypeId === type.id),
        })),
        steps: PILOT_ROTATION_STEPS,
        assignments: [],
        assignmentStamps: [],
        members: [{ id: ME, memberships: [], statuses: [], loans: [], scheduleVersions: [ROTATION] }],
        overrides: [],
        rosterOverrides: [],
        leave: [{ id: 'half', from: '2026-03-06', to: '2026-03-06', half: LEAVE_HALF_FIRST, absenceTypeId: 'annual' }],
      },
      '2026-03-06',
      '2026-03-06',
    );
    expect(atWork.map((shift) => [shift.startMinute, shift.endMinute, shift.workedHalf])).toEqual([[13 * 60, 19 * 60, 'SECOND']]);
  });
});

describe('R17.2 — a turnus set after the leave reads as leave at once', () => {
  it('erases nothing and opens nothing when a rotation puts shifts inside the leave', () => {
    const before = inputOf([MANUAL], true);
    const after = inputOf([ROTATION], true);
    expect(collisionsOf(before)).toEqual([]);
    expect(erasedCollisionsOf(after, before, [], '2026-03-01')).toEqual([]);
    expect(unresolvedCollisionsOf(collisionsOf(after), [])).toEqual([]);
    expect(leaveWinsKeysOf(collisionsOf(after))).toHaveLength(2);
    // An organization's same change opens two conflicts, and taking it back would erase both (AD-5).
    expect(unresolvedCollisionsOf(collisionsOf(inputOf([ROTATION], false)), [])).toHaveLength(2);
    expect(erasedCollisionsOf(inputOf([ROTATION], false), inputOf([MANUAL], false), [], '2026-03-01')).toHaveLength(2);
  });
});

describe('R17.1 at the server — the parity fixtures\' leave over a personal rotation is not at work', () => {
  it('drops exactly the two Dan shifts of the pilot\'s teamless member on 2027-04-13 and 2027-04-14, and nothing else', () => {
    const [pilot] = PARITY_FIXTURES;
    const organization = pilot!.organization;
    const withLeave = atWorkShiftsOf(inputsOf(organization, 'pilot-m4'), PARITY_WINDOW.from, PARITY_WINDOW.to);
    const withoutLeave = atWorkShiftsOf({ ...inputsOf(organization, 'pilot-m4'), leave: [] }, PARITY_WINDOW.from, PARITY_WINDOW.to);
    const kept = new Set(withLeave.map(digestOf));
    const gone = withoutLeave.filter((shift) => !kept.has(digestOf(shift)));
    expect(gone.map((shift) => [shift.date, shift.teamId, shift.shiftTypeId, shift.personalRotation])).toEqual([
      ['2027-04-13', null, 'pilot-dan', true],
      ['2027-04-14', null, 'pilot-dan', true],
    ]);
    expect(withLeave).toHaveLength(withoutLeave.length - 2);
  });
});
