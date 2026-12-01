import { createContext, useContext } from 'react';

import {
  ORGANIZATION_EDIT_ROUTE,
  PERSONAL_EDIT_ROUTE,
  listPathOf,
  type ShiftTypeEditRoute,
} from '@/features/shift-types/utils/edit-routes';

export { PERSONAL_EDIT_ROUTE, listPathOf, type ShiftTypeEditRoute };

/**
 * Where a listed type's edit link goes, and where its dialog closes back to
 * (story 22.3, the `/postavke-rotacije` deferral of 22.2): *Postavke rotacije*'s
 * route unless a page says otherwise, so an organization's list is unchanged.
 * *Moj turnus* provides its own (`/moj-turnus/smjene/$id`).
 */
export const ShiftTypeEditRouteContext = createContext<ShiftTypeEditRoute>(ORGANIZATION_EDIT_ROUTE);

export function useShiftTypeEditRoute(): ShiftTypeEditRoute {
  return useContext(ShiftTypeEditRouteContext);
}
