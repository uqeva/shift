import { ContactLine } from '@/components/contact-line';
import { createRoute, useNavigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { MonthNav } from '@/components/month-nav';
import { StickyHead } from '@/components/sticky-head';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { OfflineNote } from '@/components/offline-note';
import { Notice } from '@/components/ui/notice';
import { PageTitle } from '@/components/ui/page-header';
import { CalendarFilters, calendarFilterSummaryOf } from '@/features/calendar/components/calendar-filters';
import { CalendarExportMenu, CalendarModeSwitch } from '@/features/calendar/components/calendar-mode-switch';
import { CalendarMonthBody } from '@/features/calendar/components/calendar-month-body';
import { CalendarPrintHeader, calendarPrintHeaderOf } from '@/features/calendar/components/calendar-print-header';
import { LoanNoticeLine } from '@/features/calendar/components/loan-notice-line';
import { DayDetailDialog } from '@/features/calendar/components/day-detail-dialog';
import { useCalendarScreen } from '@/features/calendar/hooks/use-calendar-screen';
import { useOverrideForm } from '@/features/calendar/hooks/use-override-form';
import { useRosterForm } from '@/features/calendar/hooks/use-roster-form';
import {
  MODE_MOJ,
  MODE_SVE,
  MONTH_HEADING_ID,
  calendarSearchOf,
  type CalendarSearch,
} from '@/features/calendar/utils/month';
import { calendarMessageKey } from '@/features/calendar/services/snapshot';
import { SwapProposedLine } from '@/features/swaps/components/swap-proposed-line';
import { CalendarSetupResume } from '@/features/onboarding/components/onboarding-card';
import { showsAdminToday } from '@/features/today/services/admin-today';
import { useSwapProposed } from '@/features/swaps/hooks/use-swap-proposed';
import { usePrintMonth } from '@/hooks/print';
import { usePhone } from '@/hooks/viewport';
import { t } from '@/lib/i18n';
import { appLayoutRoute } from '@/pages/_app';
import { keepFocusOnAlert } from '@/utils/retry-focus';

/**
 * `Kalendar` — one month, every active team (story 3.1). This file composes
 * the screen; its state, its one read and its handlers are
 * `useCalendarScreen` (the day detail's, `useDayDetail`), its sections are
 * components in `@/features/calendar/components`, and every rule is in
 * `@/features/calendar/services/snapshot` and `@/features/calendar/utils`,
 * which the node suite executes.
 *
 * Member and admin alike (UX-DR31/UX-DR32): the same grid, a row per date and
 * a column per active team, each cell the shift type that team works that
 * day. The month is chosen in the URL (`?mjesec=2026-09`) — a SEARCH
 * PARAMETER, not a child route, so `router.test.ts`'s unmatched deep link
 * still lands on the root's not-found.
 *
 * TWO MODES (story 3.2a), `?prikaz=moj|sve`: *Moj raspored*, the viewer's
 * own day list, and *Sve smjene*, the grid. With no `prikaz`, a member-role
 * account below 640 px lands on the day list and everyone else on the grid.
 * Below 640 px *Sve smjene* is not a grid at all (story 21.3): `usePhone()`
 * draws the month as a day list of every shown team instead, so a phone never
 * scrolls sideways. ONE SCROLL, the page's: the grid has no inner vertical
 * scroller; its team header is a sticky strip at the top of the viewport and
 * only a wide month scrolls sideways, inside the grid's own box.
 *
 * THE GRID IS AN ARIA GRID (story 3.2b): one tab
 * stop, the arrows, Home and End moving focus by `@/features/calendar/utils/grid-keys`,
 * and every data cell a `gridcell` named in full. The legend shows only while
 * a mark is on screen. The day list stays a plain list.
 *
 * ONE TEAM (story 3.3a), `?smjena=<team id>`, and ONE PERSON (story 3.3b),
 * `?osoba=<member id>`: *Sve smjene* narrowed by the shared filter bar in the
 * compact toolbar (stories 7.5, 21.23) — `Filtri` in the toolbar row, the
 * summary as the result count under it, Smjena and Osoba chips after it with
 * `Očisti sve`. A person chosen replaces the grid with their
 * day list, headed with their name, and wins over a team. The state lives in
 * the URL alone, and the bar waits for the month, so a loading screen shows
 * the toolbar and the skeleton only. *Moj raspored* shows no filters but one
 * sentence in their place: whose schedule it is, the viewer's team, and that
 * the filters belong to *Sve smjene* (deferred-work E822).
 *
 * THE COMPACT TOOLBAR (story 21.23, UX-DR82) is one element for the
 * screen's life (`CalendarFilters`): the `<h1>`, the month control from
 * 640 px, `Filtri` in *Sve smjene*, `Prikaz ▾` with the two modes and
 * `Izvoz ▾` with *Ispiši*; under it the result count and the chips.
 *
 * THE MONTH CONTROL (story 15.7b) is ONE `MonthNav`, its slot chosen by
 * `usePhone()`: from 640 px the toolbar's `lead`, beside the `<h1>`, and the
 * Card opens on the month itself; below 640 px it is the Card's sticky head
 * at the top of the viewport while the month scrolls (`StickyHead`,
 * deferred-work E816), alone. Never two at once: their ids, heading and
 * picker state would collide. The filters are above the Card, so once the
 * Card's top has scrolled away the head shows the active filters as one line
 * (`filtersAbove`). With the read refused there is no month control, in
 * either slot.
 *
 * ONE DAY (story 3.4b): a grid cell — clicked, or Enter or Space on it — and a
 * day-list day on a team open a Dialog of that team on that date: facts only
 * since story 7.9 — the type, an admin's unresolved conflicts with "Odluči",
 * the roster and *Izmjene* — with each change in its own dialog.
 * Which day is open lives in the URL (`?dan=…&danSmjena=…`, deferred-work
 * E862): opening pushes it, so Back closes the day and Back from "Odluči"
 * reopens it; closing replaces it. Every close returns focus to the
 * opener, or to the grid's tab stop or the month heading when the opener is
 * gone.
 *
 * ONE CHANGE (story 3.5b): an admin sets a shift-type override on the open
 * day from its own dialog ("Promijeni tip smjene", story 7.9), or removes the one it has through a neutral
 * confirmation — `useOverrideForm`'s state, shown by the viewer's role and
 * decided by the database.
 *
 * ONE ROSTER CHANGE (story 3.6b): an admin takes a member off the open day's
 * shift, puts one on, or both, and removes any listed change through a
 * neutral confirmation — `useRosterForm`'s state, on the same terms.
 *
 * THE MARKS (story 5.3c): an admin sees every conflict on the month, and
 * leave as a hatch, without opening a day; a member sees their own leave and
 * nothing else. The month waits for the leave read too, and any read that
 * failed shows the one alert with a retry — a deterministic refusal shows the
 * alert alone — never a month without its marks.
 *
 * OFFLINE (story 8.2): a month read online is drawn whole from the device
 * under the as-of note (`OfflineNote`, under the heading), its time the
 * oldest of the month's reads; with any read missing, the one alert instead.
 *
 * A SWAP PROPOSED (story 12.2): a member's day detail on their own working
 * shift links to `/kalendar/zamjena`; a landed proposal returns here, on its
 * month, with one polite status line naming the date, the shift and the
 * colleague (`useSwapProposed`).
 *
 * THE MONTH PRINTS (story 16.1, UX-DR56, decision D3): *Ispiši*, in both
 * modes once a month is drawn — in the toolbar's `Izvoz ▾` at every width
 * (story 21.23), never in the phone's sticky head (its 160 px budget,
 * deferred-work E816) — opens the
 * browser's own print dialog (`usePrintMonth`). What prints is THIS page —
 * the same snapshot, the same marks under the viewer's own visibility, never a
 * second read (AD-13) — under the print stylesheet (`index.css`, scoped by
 * `data-print-month`): A4 landscape, the shell, the toolbar, the sticky
 * head and the chips not drawn, and in their place `CalendarPrintHeader`:
 * the organization, the month, the filter in words and the time printed. The
 * legend, the loan notice and the as-of note print as the screen shows them.
 *
 * The session guard is NOT here. It is registered once on the pathless `_app`
 * layout this route nests under.
 */
export function KalendarScreen() {
  const search = kalendarRoute.useSearch();
  const navigate = useNavigate({ from: kalendarRoute.fullPath });
  const screen = useCalendarScreen(search, (next, options) => {
    void navigate({
      search: next,
      replace: options?.replace ?? false,
      // A day opening or closing is a dialog over the page: the page stays where it is.
      ...(options?.keepScroll === true ? { resetScroll: false } : {}),
    });
  });
  const { snapshot, loading, refusal, month, mode, personal } = screen;
  // Story 15.7b: the one month control's slot — the compact toolbar's lead from 640 px (story 21.23), the sticky head below.
  const isPhone = usePhone();
  const monthNav =
    refusal !== null ? null : <MonthNav month={month} headingId={MONTH_HEADING_ID} onShow={screen.show} />;
  // The active filters as one line, for the phone's sticky head (deferred-work E816).
  const filterSummary =
    month === null || mode !== MODE_SVE ? null : calendarFilterSummaryOf(month);
  // *Moj raspored*'s one sentence in the filters' place (deferred-work E822).
  // A personal account has no team and no *Svi timovi*: no sentence (story 22.2).
  const ownNote =
    month === null || mode !== MODE_MOJ || personal
      ? null
      : month.ownTeamName === null
        ? t('kalendar.ownNoteNoTeam')
        : t('kalendar.ownNote', { team: month.ownTeamName });
  // STORY 16.1: the printed header, once a month is drawn.
  const { printedAt, print } = usePrintMonth();
  const printHeader = calendarPrintHeaderOf({ refused: refusal !== null, snapshot, month, mode, printedAt });
  // STORY 21.23: the toolbar's `Prikaz ▾` (the two modes) once the mode is
  // known and the month not refused, and `Izvoz ▾` with *Ispiši* once a month
  // is drawn.
  // A personal account has no mode to choose (story 22.2).
  const viewMode = refusal === null && !personal ? mode : null;
  const printable = printHeader !== null;
  // STORY 12.2: the polite line a landed swap proposal returns with.
  const { proposed: swapProposed, lineField: swapLine } = useSwapProposed();
  const overrideForm = useOverrideForm(snapshot, screen.detail, screen.leaveKeys, screen.leaveRecords);
  const rosterForm = useRosterForm(
    snapshot,
    screen.detail,
    overrideForm.latch,
    screen.candidateLeave,
    screen.leaveKeys,
    screen.leaveRecords,
  );

  return (
    <main
      data-print-month
      className="mx-auto flex w-full min-w-0 max-w-5xl flex-1 flex-col gap-6 p-6 print:max-w-none print:gap-2 print:p-0"
      aria-busy={loading}
    >
      {printHeader === null ? null : <CalendarPrintHeader text={printHeader} />}
      {/* STORY 21.23: ONE COMPACT TOOLBAR, one element for the screen's
          life — the title, the month control from 640 px, `Filtri` in *Sve
          smjene*, `Prikaz ▾` and `Izvoz ▾` — with the result count and the
          chips under it. Not printed: the printed header says the same. */}
      <CalendarFilters
        shown={mode === MODE_SVE ? month : null}
        onFilter={screen.filter}
        toolbar={{
          title: kalendarTitle(),
          lead: isPhone ? undefined : monthNav,
          after:
            viewMode === null && !printable ? undefined : (
              <>
                {viewMode === null ? null : <CalendarModeSwitch chosen={viewMode} onChoose={screen.choose} />}
                {printable ? <CalendarExportMenu onPrint={print} /> : null}
              </>
            ),
          className: 'print:hidden',
        }}
      />
      <OfflineNote offline={screen.offline} />
      {/* STORY 22.2 (UX-DR87, P-7): where *Svi timovi* would be, the contact line. */}
      {personal ? <ContactLine className="text-sm text-muted-foreground print:hidden" /> : null}
      <SwapProposedLine proposed={swapProposed} lineField={swapLine} />
      {/* STORY 19.4 (UX-DR70): an admin's way back to setup while no team exists. */}
      <CalendarSetupResume admin={!personal && showsAdminToday(snapshot?.viewer.role ?? null)} />
      {refusal === null ? null : (
        <div className="grid min-w-0 gap-2">
          <Notice role="alert">{t(calendarMessageKey(refusal))}</Notice>
          {screen.retryable ? (
            <Button
              ref={keepFocusOnAlert}
              className="h-11 w-full sm:w-auto sm:justify-self-start"
              type="button"
              variant="outline"
              onClick={screen.retry}
            >
              {t('kalendar.retry')}
            </Button>
          ) : null}
        </div>
      )}
      {refusal !== null ? null : (
        <Card className="min-w-0 print:rounded-none print:border-0">
          {/* Below 640 px only: the month control in the sticky head; from 640 px it is the toolbar's. */}
          {isPhone && monthNav !== null ? (
            <StickyHead summary={filterSummary} filtersAbove>
              <div className="flex min-w-0 flex-wrap items-center gap-2 px-4 py-2">{monthNav}</div>
            </StickyHead>
          ) : null}
          {ownNote === null ? null : (
            <p className="min-w-0 px-4 pb-4 pt-4 text-sm text-muted-foreground print:hidden">{ownNote}</p>
          )}
          {/* STORY 18.5 (UX-DR59): the viewer's own loan, covering today or ahead. */}
          {ownNote === null || month?.ownLoan === undefined ? null : (
            <LoanNoticeLine notice={month.ownLoan} className="-mt-3 min-w-0 px-4 pb-4 text-sm text-muted-foreground print:mt-0 print:pb-2" />
          )}
          <CalendarMonthBody screen={screen} />
        </Card>
      )}
      <DayDetailDialog
        detail={screen.detail}
        snapshot={snapshot}
        conflicts={screen.dayConflicts}
        staffing={screen.dayStaffing}
        groupStaffing={screen.dayGroupStaffing}
        form={overrideForm}
        roster={rosterForm}
        swapOffered={screen.swapOffered}
        swapProposed={screen.swapProposed}
        onClose={screen.closeDay}
        onClosedByBrowser={screen.closedByBrowser}
      />
    </main>
  );
}

/** The screen's `<h1>`, in the compact toolbar (story 21.23). */
function kalendarTitle(): ReactNode {
  return (
    <PageTitle asChild>
      <h1>{t('nav.kalendar')}</h1>
    </PageTitle>
  );
}

export const kalendarRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/kalendar',
  validateSearch: (search: Record<string, unknown>): CalendarSearch => calendarSearchOf(search),
  component: KalendarScreen,
});
