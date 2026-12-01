/**
 * STORY 22.3 (the `/postavke-rotacije` deferral of 22.2): the two lists a
 * shift type is edited from, and each one's editor route, as a `.ts` so the
 * screens' files hold no literal the literal sweep would read as text (the
 * `element-ids` precedent). Renders nothing.
 */

/** *Postavke rotacije*, an organization's list. */
export const ORGANIZATION_LIST = '/postavke-rotacije';
/** *Postavke rotacije*'s own editor of a type. */
export const ORGANIZATION_EDIT_ROUTE = '/postavke-rotacije/tipovi-smjena/$id';
/** *Moj turnus*, a personal account's page. */
export const PERSONAL_LIST = '/moj-turnus';
/** *Moj turnus*'s editor of a type: its dialog over `/moj-turnus`. */
export const PERSONAL_EDIT_ROUTE = '/moj-turnus/smjene/$id';

export type ShiftTypeEditRoute = typeof ORGANIZATION_EDIT_ROUTE | typeof PERSONAL_EDIT_ROUTE;

/** The list a type's editor closes back to. */
export function listPathOf(route: ShiftTypeEditRoute): typeof ORGANIZATION_LIST | typeof PERSONAL_LIST {
  return route === PERSONAL_EDIT_ROUTE ? PERSONAL_LIST : ORGANIZATION_LIST;
}
