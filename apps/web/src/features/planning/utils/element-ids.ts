/**
 * *Ručni raspored*'s element ids and the picker's one option value (story
 * 21.4), as a `.ts` so the screen's files hold no literal the literal sweep
 * would read as text (the `members/utils/element-ids` precedent).
 */

/** The picker's heading. */
export const PICKER_HEADING_ID = 'rucni-raspored-picker-heading';
/** *Računaj u tim…*. */
export const PICKER_TEAM_ID = 'rucni-raspored-picker-team';
/** *Očisti*'s hint. */
export const PICKER_CLEAR_HINT_ID = 'rucni-raspored-picker-clear-hint';
/** *Računaj u tim…*'s first option: the member's own (effective) team (R14.3). */
export const OWN_TEAM = '';
/** *Što se mijenja*'s heading. */
export const PREVIEW_HEADING_ID = 'rucni-raspored-preview-heading';
/** The erasure confirmation's id prefix. */
export const ERASURES_ID = 'rucni-raspored-erasures';
/** The phone's *Osoba*. */
export const PERSON_FIELD_ID = 'rucni-raspored-person';
/** *Popuni uzorkom* and *Kopiraj*'s buttons (story 21.5): where focus returns when their dialog closes. */
export const FILL_OPEN_ID = 'rucni-raspored-fill-open';
export const COPY_OPEN_ID = 'rucni-raspored-copy-open';
/** The two dialogs' headings and fields. */
export const FILL_HEADING_ID = 'rucni-raspored-fill-heading';
export const FILL_FROM_ID = 'rucni-raspored-fill-from';
export const FILL_TO_ID = 'rucni-raspored-fill-to';
export const FILL_OFFSET_ID = 'rucni-raspored-fill-offset';
export const FILL_OFFSET_HINT_ID = 'rucni-raspored-fill-offset-hint';
export const COPY_HEADING_ID = 'rucni-raspored-copy-heading';
export const COPY_MODE_ID = 'rucni-raspored-copy-mode';
export const COPY_SOURCE_ID = 'rucni-raspored-copy-source';
export const COPY_TARGET_ID = 'rucni-raspored-copy-target';
/** A step row's two fields, by its position. */
export function fillStepChoiceIdOf(position: number): string {
  return `rucni-raspored-fill-step-${String(position)}`;
}
export function fillStepCountIdOf(position: number): string {
  return `rucni-raspored-fill-count-${String(position)}`;
}
/** A person's checkbox in a dialog. */
export function planPersonIdOf(memberId: string): string {
  return `rucni-raspored-plan-${memberId}`;
}
/** STORY 21.6: the member page's *Dodaj smjenu* heading and its date field. */
export const ADD_SHIFT_HEADING_ID = 'member-add-shift-heading';
export const ADD_SHIFT_DATE_ID = 'member-add-shift-date';
export const ADD_SHIFT_HINT_ID = 'member-add-shift-hint';
export const ADD_SHIFT_DIALOG_HEADING_ID = 'member-add-shift-dialog-heading';
/** STORY 21.6: *Dodaj smjenu*'s date before one is chosen. */
export const NO_DATE = '';

/** STORY 22.3: *Pojedinačni dani*'s card, its form, *Što se mijenja* and the erasure confirmation. */
export const SINGLE_DAY_HEADING_ID = 'single-day-heading';
export const SINGLE_DAY_DIALOG_HEADING_ID = 'single-day-dialog-heading';
export const SINGLE_DAY_PREVIEW_HEADING_ID = 'single-day-preview-heading';
export const SINGLE_DAY_ERASURES_ID = 'single-day-erasures';
export const SINGLE_DAY_DATE_ID = 'single-day-date';
export const SINGLE_DAY_VALUE_ID = 'single-day-value';
export const SINGLE_DAY_ERROR_ID = 'single-day-error';
