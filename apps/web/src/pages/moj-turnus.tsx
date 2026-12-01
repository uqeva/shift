import { Link, createRoute } from '@tanstack/react-router';

import { Button } from '@/components/ui/button';
import { ArrowRight } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';
import { PageDescription, PageHeader, PageTitle } from '@/components/ui/page-header';
import { useCalendarSnapshot } from '@/features/calendar/hooks/use-calendar-snapshot';
import { useErasureReads } from '@/features/conflicts/hooks/use-erasure-reads';
import { PersonalTurnusCard } from '@/features/members/components/member-schedule-source-card';
import { useMemberScheduleSource } from '@/features/members/hooks/use-member-schedule-source';
import { requirePersonalTurnus } from '@/features/navigation/services/admin-guard';
import { SingleDayCard } from '@/features/planning/components/single-day-card';
import { useSingleDay } from '@/features/planning/hooks/use-single-day';
import { ShiftTypeBatchDialog } from '@/features/shift-types/components/shift-type-batch-dialog';
import { ShiftTypeListSection } from '@/features/shift-types/components/shift-type-list-section';
import { useShiftTypeBatch } from '@/features/shift-types/hooks/use-shift-type-batch';
import { useShiftTypeList } from '@/features/shift-types/hooks/use-shift-type-list';
import { PERSONAL_EDIT_ROUTE, ShiftTypeEditRouteContext } from '@/features/shift-types/hooks/use-shift-type-edit-route';
import { useOrganizationToday } from '@/hooks/organization-today';
import { t } from '@/lib/i18n';
import { NO_TEXT } from '@/utils/text';
import { appLayoutRoute } from '@/pages/_app';

/**
 * *Moj turnus* (story 22.2; story 22.3, UX-DR88, AD-24 as amended): a personal
 * account sets up its own shifts.
 *
 * A DESTINATION OF A PERSONAL ACCOUNT ALONE (`destinations.ts`'s `personal`
 * audience), under the shared admin guard, since the person is their own
 * admin. Founding lands here (`/postavljanje`'s guard), and *Danas*'s
 * *Upiši svoj turnus* links here.
 *
 * THREE BLOCKS, IN ORDER, EACH THE SHIPPED SURFACE (AD-24's one write path per
 * fact), then *Gotovo → Kalendar*:
 * 1. *Moje smjene* — the shift types' own list, and several at once in one
 *    form (`useShiftTypeBatch`: the shipped add once per row). Each type is
 *    edited in its dialog over this page (`/moj-turnus/smjene/$id`).
 * 2. *Turnus* — 21.10's schedule source for the person themself
 *    (`useMemberScheduleSource`, `personal`): *Vlastiti turnus* or *Samo
 *    ručno* from *Vrijedi od*, with the first four weeks before *Spremi*.
 * 3. *Pojedinačni dani* — one date to a shift, a day off, or back to the
 *    turnus (`useSingleDay`: *Ručni raspored*'s check and 0077's save).
 *
 * NOTHING IS PRE-FILLED (FR-97, SM-C3, P-5): no name, kind, time, date,
 * pattern or value is chosen for the person. No team, no rotation of a team,
 * no hour bands (P-11: those are *Postavke*'s).
 */
export function MojTurnusScreen() {
  const screen = useShiftTypeList();
  const batch = useShiftTypeBatch();
  const calendarRead = useCalendarSnapshot();
  const calendarSnapshot = calendarRead.data ?? null;
  const { today } = useOrganizationToday(calendarSnapshot?.timeZone ?? null);
  const readErasures = useErasureReads();
  const memberId = calendarSnapshot?.viewer.memberId ?? null;
  const turnus = useMemberScheduleSource(
    // No member until the calendar lands: the card says it is loading, and offers nothing.
    { id: memberId ?? NO_TEXT, today, calendarSnapshot, readErasures },
    { personal: true },
  );
  const day = useSingleDay({ memberId, calendarSnapshot, readErasures });

  return (
    <ShiftTypeEditRouteContext.Provider value={PERSONAL_EDIT_ROUTE}>
      <main className="mx-auto flex w-full min-w-0 max-w-5xl flex-1 flex-col gap-6 p-6" aria-busy={screen.loading}>
        <PageHeader>
          <div className="min-w-0">
            <PageTitle asChild>
              <h1>{t('nav.mojTurnus')}</h1>
            </PageTitle>
            <PageDescription>{t('mojTurnus.lede')}</PageDescription>
          </div>
        </PageHeader>
        {batch.saved === null || batch.open ? null : (
          <Notice role="status">{t('mojTurnus.types.saved', { count: batch.saved })}</Notice>
        )}
        <ShiftTypeListSection
          screen={screen}
          heading={t('mojTurnus.types.title')}
          add={{ label: t('mojTurnus.types.open'), open: batch.openForm, opener: batch.opener }}
        />
        <ShiftTypeBatchDialog batch={batch} />
        <PersonalTurnusCard source={turnus} />
        <SingleDayCard day={day} />
        <Button asChild className="h-11 w-full sm:w-auto sm:self-start">
          <Link to="/kalendar">
            {t('mojTurnus.done')}
            <ArrowRight aria-hidden />
          </Link>
        </Button>
      </main>
    </ShiftTypeEditRouteContext.Provider>
  );
}

export const mojTurnusRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/moj-turnus',
  /** The shared admin guard, then an organization sent to *Postavke rotacije* (`requirePersonalTurnus`, story 22.4): the person is their own admin. */
  beforeLoad: requirePersonalTurnus,
  component: MojTurnusScreen,
});
