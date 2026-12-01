import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  BATCH_NAME_REPEATED,
  SHIFT_TYPE_CREATED_WITHOUT_TIMES,
  SHIFT_TYPE_KIND_MISSING,
  SHIFT_TYPE_NAME_CONTROL,
  SHIFT_TYPE_NAME_EMPTY,
  SHIFT_TYPE_NAME_TAKEN,
  SHIFT_TYPE_NONWORKING,
  SHIFT_TYPE_TIME_INVALID,
  SHIFT_TYPE_WORKING,
  batchRefusalMessageKey,
  batchRefusalsOf,
  createShiftTypes,
  enteredShiftTypeRefusalOf,
  type EnteredShiftType,
  type ShiftTypeVersionWriteTable,
  type ShiftTypeWriteAnswer,
  type ShiftTypeWriteTable,
} from '@/features/shift-types/services/write';

/**
 * STORY 22.3 (UX-DR88; FR-97, P-5): *Moje smjene*'s several-at-once form —
 * every row refused by the add's own rules before anything is sent, then the
 * shipped add once per row, stopping at the first that fails.
 */

const ORGANIZATION = '00000000-0000-4000-8000-000000000001';
const TODAY = '2026-12-01';

const JUTARNJA: EnteredShiftType = { name: 'Jutarnja', kind: SHIFT_TYPE_WORKING, start: '06:00', end: '14:00' };
const ODMOR: EnteredShiftType = { name: 'Odmor', kind: SHIFT_TYPE_NONWORKING, start: '', end: '' };
const POPODNEVNA: EnteredShiftType = { name: 'Popodnevna', kind: SHIFT_TYPE_WORKING, start: '14:00', end: '22:00' };

const CREATED: ShiftTypeWriteAnswer = { data: [{ id: 'new-id' }], error: null };
const TAKEN: ShiftTypeWriteAnswer = {
  data: null,
  error: { code: '23505', message: 'duplicate key value violates unique constraint "shift_types_organization_name_key"' },
};
const REFUSED: ShiftTypeWriteAnswer = { data: null, error: { code: '42501', message: 'new row violates row-level security policy' } };

/** The two tables, each answering its inserts in turn, recording what was sent. */
function tables(types: readonly ShiftTypeWriteAnswer[], versions: readonly ShiftTypeWriteAnswer[] = []) {
  const sent = { types: [] as unknown[], versions: [] as unknown[] };
  const table = (answers: readonly ShiftTypeWriteAnswer[], into: unknown[]) => ({
    insert(values: Readonly<Record<string, unknown>>) {
      into.push(values);
      const answer = answers[into.length - 1] ?? CREATED;
      return { select: () => Promise.resolve(answer) };
    },
    update() {
      throw new Error('no update in an add');
    },
    delete() {
      throw new Error('no delete in an add');
    },
  });

  return {
    sent,
    both: {
      types: table(types, sent.types) as unknown as ShiftTypeWriteTable,
      versions: table(versions, sent.versions) as unknown as ShiftTypeVersionWriteTable,
    },
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the rows refused before anything is sent', () => {
  it('refuses a row by the add’s own rules: a blank name, two lines, no kind, an invalid time', () => {
    expect(enteredShiftTypeRefusalOf({ ...JUTARNJA, name: '   ' })).toBe(SHIFT_TYPE_NAME_EMPTY);
    expect(enteredShiftTypeRefusalOf({ ...JUTARNJA, name: 'Jutar\nnja' })).toBe(SHIFT_TYPE_NAME_CONTROL);
    expect(enteredShiftTypeRefusalOf({ ...JUTARNJA, kind: null })).toBe(SHIFT_TYPE_KIND_MISSING);
    expect(enteredShiftTypeRefusalOf({ ...JUTARNJA, start: '' })).toBe(SHIFT_TYPE_TIME_INVALID);
    // A non-working row has no times to refuse.
    expect(enteredShiftTypeRefusalOf(ODMOR)).toBeNull();
    expect(enteredShiftTypeRefusalOf(JUTARNJA)).toBeNull();
  });

  it('refuses a name a type in use holds, or an earlier row, trimmed and case-insensitive (0013’s key)', () => {
    expect(batchRefusalsOf([JUTARNJA, ODMOR], [])).toEqual([null, null]);
    expect(batchRefusalsOf([JUTARNJA, { ...ODMOR, name: ' jutarnja ' }], [])).toEqual([null, BATCH_NAME_REPEATED]);
    expect(batchRefusalsOf([JUTARNJA, ODMOR], ['ODMOR'])).toEqual([null, SHIFT_TYPE_NAME_TAKEN]);
    expect(batchRefusalsOf([{ ...JUTARNJA, kind: null }, ODMOR], [])).toEqual([SHIFT_TYPE_KIND_MISSING, null]);
  });

  it('words a repeated name, and every other refusal as the single add does', () => {
    expect(batchRefusalMessageKey(BATCH_NAME_REPEATED)).toBe('mojTurnus.types.error.repeated');
    expect(batchRefusalMessageKey(SHIFT_TYPE_NAME_TAKEN)).toBe('rotation.shiftTypes.error.nameTaken');
  });
});

describe('one save, the shipped add once per row', () => {
  it('matrix: two types at once — two inserts, one version for the working one', async () => {
    const { sent, both } = tables([CREATED, CREATED], [CREATED]);
    const result = await createShiftTypes(both, ORGANIZATION, [JUTARNJA, ODMOR], TODAY);

    expect(result).toEqual({ created: 2, failed: null, refetch: true });
    expect(sent.types).toEqual([
      { organization_id: ORGANIZATION, name: 'Jutarnja', is_working: true },
      { organization_id: ORGANIZATION, name: 'Odmor', is_working: false },
    ]);
    expect(sent.versions).toEqual([
      { organization_id: ORGANIZATION, shift_type_id: 'new-id', start_time: '06:00', end_time: '14:00', effective_from: TODAY },
    ]);
  });

  it('matrix: the second write refused — the first stays created, the second named, the third never sent', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { sent, both } = tables([CREATED, TAKEN, CREATED], [CREATED, CREATED]);
    const result = await createShiftTypes(both, ORGANIZATION, [JUTARNJA, ODMOR, POPODNEVNA], TODAY);

    expect(result).toEqual({ created: 1, failed: { index: 1, code: SHIFT_TYPE_NAME_TAKEN }, refetch: true });
    expect(sent.types).toHaveLength(2);
  });

  it('a first row refused writes nothing and re-reads nothing', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { both } = tables([REFUSED]);
    const result = await createShiftTypes(both, ORGANIZATION, [JUTARNJA], TODAY);

    expect(result.created).toBe(0);
    expect(result.failed?.index).toBe(0);
    expect(result.refetch).toBe(false);
  });

  it('a type created without its times exists: it counts as created, and the failure names it', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { both } = tables([CREATED, CREATED], [REFUSED]);
    const result = await createShiftTypes(both, ORGANIZATION, [JUTARNJA, ODMOR], TODAY);

    expect(result).toEqual({ created: 1, failed: { index: 0, code: SHIFT_TYPE_CREATED_WITHOUT_TIMES }, refetch: true });
  });
});
