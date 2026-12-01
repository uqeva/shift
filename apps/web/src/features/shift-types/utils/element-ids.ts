/**
 * STORY 22.3: *Moje smjene*'s several-at-once form's element ids, as a `.ts`
 * so the screen's files hold no literal the literal sweep would read as text
 * (the `members/utils/element-ids` precedent). A row's ids carry its key, its
 * identity while rows come and go.
 */

/** The form's heading. */
export const BATCH_HEADING_ID = 'shift-type-batch-heading';

/** A row's name field: where focus goes for a refused row or a row added. */
export function batchNameFieldId(key: number): string {
  return `shift-type-batch-name-${String(key)}`;
}

/** A row's kind. */
export function batchKindFieldId(key: number): string {
  return `shift-type-batch-kind-${String(key)}`;
}

/** A row's start. */
export function batchStartFieldId(key: number): string {
  return `shift-type-batch-start-${String(key)}`;
}

/** A row's end. */
export function batchEndFieldId(key: number): string {
  return `shift-type-batch-end-${String(key)}`;
}

/** A row's refusal. */
export function batchErrorId(key: number): string {
  return `shift-type-batch-error-${String(key)}`;
}
