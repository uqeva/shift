
import { CircleDashedBold, ClockBold, UsersThreeBold, type IconComponent } from '@/components/ui/icon';
import type { CalendarDay, CalendarMonth } from '@/features/calendar/utils/month';

/**
 * The calendar's modifier vocabulary (story 3.2b, UX-DR8, UX-DR12): a FIXED
 * set of five marks any cell can carry, alone or together — conflict,
 * overridden, leave, uncovered and short-staffed — each with a glyph, a ring,
 * hatch or edge and a label. Later stories only NAME the marks a cell carries (3.5 writes
 * `modifiers: ['overridden']`); the look, the legend and the words are here,
 * once.
 *
 * NEVER COLOUR ALONE: every modifier has a glyph and a label beside its
 * treatment, and a cell's label for assistive technology names each one.
 *
 * ALL FIVE ARE DERIVED, in `@/features/calendar/utils/month`: `overridden`,
 * where a shift-type override replaced the projected type (story 3.5a) or a
 * roster override changed who works it (story 3.6a); `conflict` and `leave`,
 * from the collisions and the live leave the viewer may see (story 5.3c); and
 * `uncovered`, on an admin's grid cell whose conflict was accepted as
 * uncovered (story 5.4b); and `shortStaffed`, on an admin's grid cell whose
 * working shift has fewer people at work than *Najmanje ljudi u smjeni*
 * (story 11.3, the domain's `shortStaffedShiftsOf`).
 *
 * TWO GLYPHS ARE TEXT AND TWO ARE ICONS (story 5.3c, human): `⚠` and `✎` stay
 * text; leave and uncovered are the icons `ClockBold` and `CircleDashedBold`
 * (Phosphor `bold`, through `@/components/ui/icon`, story 15.1), because no
 * face covers U+25F7 or U+25CC. BOLD, NOT FILL (human decision 2026-10-30):
 * the fill marks are solid discs whose knockouts vanish at 12 px, while the
 * bold outlines differ by drawn shape — a ring with hands against a dashed
 * ring — which `test/typography-coverage.test.ts` proves on the rasterized
 * marks. Short-staffed's `UsersThreeBold` (story 11.3) is three figures, told
 * apart from both by the same proof. Every glyph is `aria-hidden` and drawn in
 * the cell's own foreground (`currentColor`), as its hatch is — short-staffed's
 * too: its `warning` token is the edge's bar, never the glyph, since a
 * warning-coloured glyph cannot reach 3:1 on every fill.
 *
 * PURE, and executed by the node suite (AD-15): `pages/kalendar.tsx` renders
 * what these rules return.
 */

/**
 * The five modifiers' ids. `destructive` is conflict's alone, and `warning`
 * short-staffed's alone; no other mark uses either.
 */
export const MODIFIER_CONFLICT = 'conflict';
export const MODIFIER_OVERRIDDEN = 'overridden';
export const MODIFIER_LEAVE = 'leave';
export const MODIFIER_UNCOVERED = 'uncovered';
export const MODIFIER_SHORT_STAFFED = 'shortStaffed';

/** The five modifiers, in their canonical order. */
export const CALENDAR_MODIFIER_IDS = [
  MODIFIER_CONFLICT,
  MODIFIER_OVERRIDDEN,
  MODIFIER_LEAVE,
  MODIFIER_UNCOVERED,
  MODIFIER_SHORT_STAFFED,
] as const;

export type CalendarModifier = (typeof CALENDAR_MODIFIER_IDS)[number];

/**
 * How a modifier is drawn: a 2 px inset ring, a hatch over the type's own
 * fill, or an edge — short-staffed's 3 px `warning` bar inside the bottom
 * edge, innermost of every band (story 11.3).
 */
export type ModifierTreatment = 'ring' | 'hatch' | 'edge';

/** A glyph drawn as text. */
export const GLYPH_TEXT = 'text';
/** A glyph drawn as an icon from `@/components/ui/icon`, in `currentColor`. */
export const GLYPH_ICON = 'icon';

/** A modifier's glyph: a character, or an icon. */
export type ModifierGlyph =
  | { readonly kind: typeof GLYPH_TEXT; readonly text: string }
  | { readonly kind: typeof GLYPH_ICON; readonly icon: IconComponent };

/** One modifier as the calendar draws and names it. */
export interface CalendarModifierEntry {
  readonly id: CalendarModifier;
  /** Beside the name or letter, `aria-hidden`: the label carries the meaning. */
  readonly glyph: ModifierGlyph;
  readonly treatment: ModifierTreatment;
  /** What it is called, in the legend and in a cell's label. */
  readonly labelKey: ReturnType<typeof modifierMessageKey>;
}

/**
 * An unresolved conflict's mark, `aria-hidden` wherever it is drawn: the
 * calendar's cells, and *Sati*'s count beside the figures (story 5.3d).
 */
export const CONFLICT_GLYPH = '⚠';

/** The vocabulary, in canonical order. */
export const CALENDAR_MODIFIERS: readonly CalendarModifierEntry[] = [
  {
    id: MODIFIER_CONFLICT,
    glyph: { kind: GLYPH_TEXT, text: CONFLICT_GLYPH },
    treatment: 'ring',
    labelKey: modifierMessageKey(MODIFIER_CONFLICT),
  },
  {
    id: MODIFIER_OVERRIDDEN,
    glyph: { kind: GLYPH_TEXT, text: '✎' },
    treatment: 'ring',
    labelKey: modifierMessageKey(MODIFIER_OVERRIDDEN),
  },
  {
    id: MODIFIER_LEAVE,
    glyph: { kind: GLYPH_ICON, icon: ClockBold },
    treatment: 'hatch',
    labelKey: modifierMessageKey(MODIFIER_LEAVE),
  },
  {
    id: MODIFIER_UNCOVERED,
    glyph: { kind: GLYPH_ICON, icon: CircleDashedBold },
    treatment: 'hatch',
    labelKey: modifierMessageKey(MODIFIER_UNCOVERED),
  },
  {
    id: MODIFIER_SHORT_STAFFED,
    glyph: { kind: GLYPH_ICON, icon: UsersThreeBold },
    treatment: 'edge',
    labelKey: modifierMessageKey(MODIFIER_SHORT_STAFFED),
  },
];

/** The label a modifier is named by, in the legend and in a cell's label. Exhaustive. */
export function modifierMessageKey(
  modifier: CalendarModifier,
):
  | 'kalendar.modifier.conflict'
  | 'kalendar.modifier.overridden'
  | 'kalendar.modifier.leave'
  | 'kalendar.modifier.uncovered'
  | 'kalendar.modifier.shortStaffed' {
  switch (modifier) {
    case MODIFIER_CONFLICT:
      return 'kalendar.modifier.conflict';
    case MODIFIER_OVERRIDDEN:
      return 'kalendar.modifier.overridden';
    case MODIFIER_LEAVE:
      return 'kalendar.modifier.leave';
    case MODIFIER_UNCOVERED:
      return 'kalendar.modifier.uncovered';
    case MODIFIER_SHORT_STAFFED:
      return 'kalendar.modifier.shortStaffed';
    default: {
      const unhandled: never = modifier;

      return unhandled;
    }
  }
}

/** What a cell with no rotation in effect is named for assistive technology. */
export function noRotationMessageKey(): 'kalendar.noRotation' {
  return 'kalendar.noRotation';
}

/**
 * The rings, precomposed in `index.css` over the existing tokens: conflict's
 * `destructive` ring outermost, overridden's inside it, so both stay visible
 * together as nested 2 px bands.
 *
 * STORY 11.3: short-staffed's EDGE, the 3 px `warning` bar inside the bottom
 * edge, is an inset box-shadow too, precomposed with the rings so it is always
 * the innermost band: alone, and inside each ring and both. Seven utilities,
 * one per subset that draws anything.
 */
export const RING_CONFLICT_CLASS = 'modifier-ring-conflict';
export const RING_OVERRIDDEN_CLASS = 'modifier-ring-overridden';
export const RING_BOTH_CLASS = 'modifier-ring-conflict-overridden';
export const EDGE_SHORT_STAFFED_CLASS = 'modifier-edge-short-staffed';
export const RING_CONFLICT_SHORT_STAFFED_CLASS = 'modifier-ring-conflict-short-staffed';
export const RING_OVERRIDDEN_SHORT_STAFFED_CLASS = 'modifier-ring-overridden-short-staffed';
export const RING_BOTH_SHORT_STAFFED_CLASS = 'modifier-ring-conflict-overridden-short-staffed';

/**
 * The hatches, `background-image` layers over the type's `bg-*` base fill:
 * leave at −45°, uncovered at 45°, and both together a cross-hatch — each
 * drawn in the cell's own foreground (`currentColor`), so the stripe reads
 * on every slot, the inverted `shift-slot-2` included (story 5.3c).
 */
export const HATCH_LEAVE_CLASS = 'modifier-hatch-leave';
export const HATCH_UNCOVERED_CLASS = 'modifier-hatch-uncovered';
export const HATCH_BOTH_CLASS = 'modifier-hatch-leave-uncovered';

/** The modifiers given, in canonical order, each once. */
export function canonicalModifiersOf(modifiers: readonly CalendarModifier[]): readonly CalendarModifier[] {
  const present = new Set(modifiers);

  return CALENDAR_MODIFIER_IDS.filter((modifier) => present.has(modifier));
}

/** How a set of modifiers draws on one cell. */
export interface ModifierTreatmentShown {
  /** The modifiers, in canonical order, each once. */
  readonly modifiers: readonly CalendarModifier[];
  /** The ring and hatch classes, space-separated; `''` for none. */
  readonly className: string;
  /** The glyphs, in canonical order, text and icon alike. */
  readonly glyphs: readonly ModifierGlyph[];
  /** The TEXT glyphs alone as one run: `⚠✎`. An icon is drawn by its glyph, never here. */
  readonly glyphText: string;
}

/** The one box-shadow utility for the rings and the edge together: seven, or none. */
function ringClassOf(conflict: boolean, overridden: boolean, shortStaffed: boolean): string | null {
  if (shortStaffed) {
    if (conflict && overridden) return RING_BOTH_SHORT_STAFFED_CLASS;
    if (conflict) return RING_CONFLICT_SHORT_STAFFED_CLASS;
    if (overridden) return RING_OVERRIDDEN_SHORT_STAFFED_CLASS;

    return EDGE_SHORT_STAFFED_CLASS;
  }
  if (conflict && overridden) return RING_BOTH_CLASS;
  if (conflict) return RING_CONFLICT_CLASS;
  if (overridden) return RING_OVERRIDDEN_CLASS;

  return null;
}

function hatchClassOf(leave: boolean, uncovered: boolean): string | null {
  if (leave && uncovered) return HATCH_BOTH_CLASS;
  if (leave) return HATCH_LEAVE_CLASS;
  if (uncovered) return HATCH_UNCOVERED_CLASS;

  return null;
}

/**
 * The classes and glyphs of any subset of the five, composed: both rings stay
 * visible together with the edge inside them, both hatches stay visible
 * together, and each overlays the type's base fill rather than replacing it.
 */
export function modifierTreatmentOf(modifiers: readonly CalendarModifier[]): ModifierTreatmentShown {
  const shown = canonicalModifiersOf(modifiers);
  const has = (modifier: CalendarModifier): boolean => shown.includes(modifier);
  const classes = [
    ringClassOf(has(MODIFIER_CONFLICT), has(MODIFIER_OVERRIDDEN), has(MODIFIER_SHORT_STAFFED)),
    hatchClassOf(has(MODIFIER_LEAVE), has(MODIFIER_UNCOVERED)),
  ].filter((name) => name !== null);

  const glyphs = shown.map((modifier) => glyphOf(modifier));
  const glyphText = glyphs.map((glyph) => (glyph.kind === GLYPH_TEXT ? glyph.text : '')).join('');

  return { modifiers: shown, className: classes.join(' '), glyphs, glyphText };
}

/**
 * A modifier's glyph.
 *
 * @throws RangeError for a value outside the vocabulary — never a blank mark.
 */
export function glyphOf(modifier: CalendarModifier): ModifierGlyph {
  const entry = CALENDAR_MODIFIERS.find((one) => one.id === modifier);

  if (entry === undefined) throw new RangeError(`${String(modifier)} is not a calendar modifier`);

  return entry.glyph;
}

/**
 * The modifiers present on the cells shown, in canonical order: the legend.
 * Empty means no legend at all — no tooltip and no info icon either.
 */
export function legendOf(
  cells: Iterable<{ readonly modifiers: readonly CalendarModifier[] } | null>,
): readonly CalendarModifier[] {
  const present: CalendarModifier[] = [];

  for (const cell of cells) if (cell !== null) present.push(...cell.modifiers);

  return canonicalModifiersOf(present);
}

/**
 * STORY 21.6 (Design Note 3): whether the legend adds the assigned pencil —
 * any cell shown is a Personal Shift or carries a staffing group. It is a
 * cell field, not a sixth modifier, so it is asked apart from {@link legendOf}.
 */
export function legendAssignedOf(
  cells: Iterable<{ readonly assigned?: true; readonly groups?: readonly unknown[] } | null>,
): boolean {
  for (const cell of cells) {
    if (cell !== null && (cell.assigned === true || (cell.groups ?? []).length > 0)) return true;
  }

  return false;
}

/** What separates the parts of a cell's label, and the marks' names in the day list. */
export const LABEL_SEPARATOR = ', ';

/**
 * STORY 21.6 (UX-DR73): what an assigned shift — a day list's Personal
 * Shift, or a grid cell's staffing group — is named by in a label.
 */
export function assignedMessageKey(): 'kalendar.cell.assigned' {
  return 'kalendar.cell.assigned';
}

/** STORY 21.6: what a Personal Shift counted with no team names in place of a team. */
export function noTeamMessageKey(): 'kalendar.cell.noTeam' {
  return 'kalendar.cell.noTeam';
}

/**
 * STORY 21.18 (UX-DR78): the word a holiday is named by — after the date as
 * `blagdan {name}`, and in the type's place on a cell the holiday emptied.
 */
export function holidayWordMessageKey(): 'kalendar.holiday.word' {
  return 'kalendar.holiday.word';
}

/** Every key a cell's label resolves through. */
export type CellLabelKey =
  | ReturnType<typeof modifierMessageKey>
  | ReturnType<typeof noRotationMessageKey>
  | ReturnType<typeof assignedMessageKey>
  | ReturnType<typeof noTeamMessageKey>
  | ReturnType<typeof holidayWordMessageKey>;

export type CellLabelTranslate = (key: CellLabelKey) => string;

/** What a cell's label is read from: its date, its team, and the cell itself. */
export interface CellLabelSource {
  /** `subota` */
  readonly weekday: string;
  /** `26.09.` */
  readonly dayMonth: string;
  /** The team's full name — never its letter; `null` names none (a personal account's shift, story 22.2). */
  readonly teamName: string | null;
  /** The type's name — never its letter — or `null` where no rotation is in effect. */
  readonly name: string | null;
  readonly range: string | null;
  readonly modifiers: readonly CalendarModifier[];
  /** STORY 21.6: a Personal Shift, named `dodijeljeno ručno` after its type and range. */
  readonly assigned?: boolean;
  /** STORY 21.6: the cell's staffing groups, each named after the cell's own words. */
  readonly groups?: readonly { readonly name: string; readonly range: string | null }[];
  /** STORY 21.18: the date's holiday name, read as `blagdan {name}` after the date. */
  readonly holiday?: string;
  /** STORY 21.18: a holiday emptied the cell, so its type reads `blagdan`, never "no rotation". */
  readonly offForHoliday?: boolean;
}

/**
 * A cell's full label for assistive technology, the same at every width:
 * `subota 26.09., Smjena A, Noć, 19:00–07:00`, then `dodijeljeno ručno` for
 * a Personal Shift (story 21.6), then each modifier's label in canonical
 * order, then each staffing group (story 21.6) as `Dan, 08:00–16:00,
 * dodijeljeno ručno`. A team with no rotation but a group names the group
 * alone, never "no rotation". Never a letter.
 */
export function cellLabelOf(source: CellLabelSource, translate: CellLabelTranslate): string {
  const groups = source.groups ?? [];
  const assigned = translate(assignedMessageKey());
  // STORY 21.18: `blagdan {name}` after the date; `blagdan` in an emptied cell's type slot.
  const empty = source.offForHoliday === true ? translate(holidayWordMessageKey()) : translate(noRotationMessageKey());

  return [
    `${source.weekday} ${source.dayMonth}`,
    ...(source.holiday === undefined ? [] : [`${translate(holidayWordMessageKey())} ${source.holiday}`]),
    ...(source.teamName === null ? [] : [source.teamName]),
    // STORY 21.18: an emptied cell keeps its `blagdan` slot before its groups.
    ...(source.name === null && groups.length > 0 && source.offForHoliday !== true ? [] : [source.name ?? empty]),
    ...(source.range === null ? [] : [source.range]),
    ...(source.assigned === true ? [assigned] : []),
    ...canonicalModifiersOf(source.modifiers).map((modifier) => translate(modifierMessageKey(modifier))),
    ...groups.flatMap((group) => [group.name, ...(group.range === null ? [] : [group.range]), assigned]),
  ].join(LABEL_SEPARATOR);
}

/**
 * The marks' names as the day list reads them after the type and range, each
 * led by {@link LABEL_SEPARATOR} (`, Čeka odluku, Godišnji`), in canonical order;
 * `''` for none.
 */
export function modifierNamesTextOf(modifiers: readonly CalendarModifier[], translate: CellLabelTranslate): string {
  return canonicalModifiersOf(modifiers)
    .map((modifier) => `${LABEL_SEPARATOR}${translate(modifierMessageKey(modifier))}`)
    .join('');
}

/**
 * Every grid cell's {@link cellLabelOf}, row for row and column for column:
 * each read from its row's date, its column's team and itself.
 *
 * @throws RangeError for a cell with no column — never a label with no team.
 */
export function gridCellLabelsOf(
  month: Pick<CalendarMonth, 'columns' | 'rows'>,
  translate: CellLabelTranslate,
): readonly (readonly string[])[] {
  return month.rows.map((row) =>
    row.cells.map((cell, column) => {
      const team = month.columns[column];

      if (team === undefined) throw new RangeError(`the cell of ${cell.teamId} on ${row.date} has no column`);

      return cellLabelOf(
        {
          weekday: row.weekday,
          dayMonth: row.dayMonth,
          teamName: team.name,
          name: cell.name,
          range: cell.range,
          modifiers: cell.modifiers,
          ...(cell.groups === undefined ? {} : { groups: cell.groups }),
          ...(row.holiday === undefined ? {} : { holiday: row.holiday }),
          ...(cell.offForHoliday === true ? { offForHoliday: true } : {}),
        },
        translate,
      );
    }),
  );
}

/**
 * Every day-list shift's {@link cellLabelOf}, the grid cell's full label, for
 * the button that opens its detail (story 3.4b), day for day and shift for
 * shift (story 3.6a); `null` for a team `teams` lacks — never a label with no
 * team. A day with no shift has none. A Personal Shift counted with no team
 * (story 21.6) names `bez tima` in the team's place, and is labelled, though
 * it opens no day.
 */
export function dayListLabelsOf(
  days: readonly CalendarDay[],
  teams: readonly { readonly id: string; readonly name: string }[],
  translate: CellLabelTranslate,
  personal = false,
): readonly (readonly (string | null)[])[] {
  const names = new Map(teams.map((team) => [team.id, team.name]));

  return days.map((day) =>
    day.shifts.map((shift) => {
      // STORY 22.2 (AD-29): a personal account's shift names no team, not even `bez tima`.
      const teamName = shift.teamId === null ? (personal ? null : translate(noTeamMessageKey())) : names.get(shift.teamId);

      if (teamName === undefined) return null;

      return cellLabelOf(
        {
          weekday: day.weekday,
          dayMonth: day.dayMonth,
          teamName,
          name: shift.cell.name,
          range: shift.cell.range,
          modifiers: shift.cell.modifiers,
          assigned: shift.cell.assigned === true,
          ...(day.holiday === undefined ? {} : { holiday: day.holiday }),
          ...(shift.cell.offForHoliday === true ? { offForHoliday: true } : {}),
        },
        translate,
      );
    }),
  );
}
