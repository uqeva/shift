import { createRoute } from '@tanstack/react-router';

import { requirePersonalTurnus } from '@/features/navigation/services/admin-guard';
import { PERSONAL_EDIT_ROUTE, ShiftTypeEditRouteContext } from '@/features/shift-types/hooks/use-shift-type-edit-route';
import { appLayoutRoute } from '@/pages/_app';
import { MojTurnusScreen } from '@/pages/moj-turnus';
import { ShiftTypeEditOver } from '@/pages/postavke-rotacije.tipovi-smjena.$id';

/**
 * `/moj-turnus/smjene/$id` (story 22.3; the `/postavke-rotacije` deferral of
 * 22.2): one of a personal account's shift types, edited in *Postavke
 * rotacije*'s own dialog (`ShiftTypeEditOver`: rename, times from a date,
 * archive) over *Moj turnus*, so the URL stays the person's page, *Moj turnus*
 * is the destination marked current, and closing returns to `/moj-turnus`.
 * The same one read, rules and writes as `/postavke-rotacije/tipovi-smjena/$id`.
 */
export function MojTurnusSmjenaScreen() {
  const { id } = mojTurnusSmjenaRoute.useParams();

  return (
    <ShiftTypeEditRouteContext.Provider value={PERSONAL_EDIT_ROUTE}>
      <ShiftTypeEditOver key={id} id={id} list={<MojTurnusScreen />} />
    </ShiftTypeEditRouteContext.Provider>
  );
}

export const mojTurnusSmjenaRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/moj-turnus/smjene/$id',
  /** *Moj turnus*'s guard (`requirePersonalTurnus`): an organization goes to its own type's editor. */
  beforeLoad: requirePersonalTurnus,
  component: MojTurnusSmjenaScreen,
});
