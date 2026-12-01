import { createRoute } from '@tanstack/react-router';

import { PageDescription, PageHeader, PageTitle } from '@/components/ui/page-header';
import { t } from '@/lib/i18n';
import { requireAdmin } from '@/features/navigation/services/admin-guard';
import { ShiftTypeAddDialog } from '@/features/shift-types/components/shift-type-add-dialog';
import { ShiftTypeListSection } from '@/features/shift-types/components/shift-type-list-section';
import { useShiftTypeList } from '@/features/shift-types/hooks/use-shift-type-list';
import { appLayoutRoute } from '@/pages/_app';

/**
 * *Moj turnus* (story 22.2; AD-29, UX-DR87): a personal account's own shifts.
 *
 * A DESTINATION OF A PERSONAL ACCOUNT ALONE (`destinations.ts`'s `personal`
 * audience), under the shared admin guard, since the person is their own
 * admin. It COMPOSES the shipped surfaces and writes through them only (AD-24's
 * one write path per fact): today *Moje smjene*, the shift types' own list,
 * add dialog and edit route (`/postavke-rotacije/tipovi-smjena/$id`, whose
 * list behind the dialog is this one for a personal account). Story 22.3 adds
 * the turnus from a date and the single days to this page.
 *
 * No team, no rotation of a team: those are an organization's (*Postavke
 * rotacije*).
 */
export function MojTurnusScreen() {
  const screen = useShiftTypeList();

  return (
    <main className="mx-auto flex w-full min-w-0 max-w-5xl flex-1 flex-col gap-6 p-6" aria-busy={screen.loading}>
      <PageHeader>
        <div className="min-w-0">
          <PageTitle asChild>
            <h1>{t('nav.mojTurnus')}</h1>
          </PageTitle>
          <PageDescription>{t('mojTurnus.lede')}</PageDescription>
        </div>
      </PageHeader>
      <ShiftTypeListSection screen={screen} />
      <ShiftTypeAddDialog screen={screen} />
    </main>
  );
}

export const mojTurnusRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/moj-turnus',
  /** The shared admin guard (`@/features/navigation/services/admin-guard`): the person is their own admin. */
  beforeLoad: requireAdmin,
  component: MojTurnusScreen,
});
