import type { ReactNode } from 'react';

import { OfflineWriteNote } from '@/components/offline-write-note';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Notice } from '@/components/ui/notice';
import { Select } from '@/components/ui/select';
import { ErasureDialog } from '@/features/conflicts/components/erasure-dialog';
import { memberErasureCopyOf } from '@/features/members/utils/erasure-copy';
import { ManualPreviewBody } from '@/features/planning/components/manual-preview-dialog';
import type { SingleDay } from '@/features/planning/hooks/use-single-day';
import { manualRefusalMessageKey, type ManualRefusal } from '@/features/planning/services/manual-save';
import {
  DAY_FOLLOWS_TURNUS,
  DAY_INACTIVE,
  DAY_NO_DATE,
  DAY_NO_VALUE,
  DAY_UNCHANGED,
  SINGLE_DAY_CLEAR,
  SINGLE_DAY_OFF,
  SINGLE_DAY_UNCHOSEN,
  singleDayRefusalMessageKey,
  type SingleDayRefusal,
} from '@/features/planning/services/single-cell';
import {
  SINGLE_DAY_DATE_ID as DATE_ID,
  SINGLE_DAY_DIALOG_HEADING_ID as DIALOG_HEADING_ID,
  SINGLE_DAY_ERASURES_ID as ERASURES_ID,
  SINGLE_DAY_ERROR_ID as ERROR_ID,
  SINGLE_DAY_HEADING_ID as HEADING_ID,
  SINGLE_DAY_PREVIEW_HEADING_ID as PREVIEW_HEADING_ID,
  SINGLE_DAY_VALUE_ID as VALUE_ID,
} from '@/features/planning/utils/element-ids';
import { ShortStaffedBlock } from '@/features/staffing/components/short-staffed-block';
import { t } from '@/lib/i18n';
import { useWriteGate } from '@/lib/offline/use-write-gate';

const DAY_REFUSALS: ReadonlySet<string> = new Set([DAY_NO_DATE, DAY_NO_VALUE, DAY_INACTIVE, DAY_UNCHANGED, DAY_FOLLOWS_TURNUS]);

/** A refusal in words: the day's own, or the save's. */
function refusalText(code: SingleDayRefusal | ManualRefusal): string {
  return DAY_REFUSALS.has(code) ? t(singleDayRefusalMessageKey(code as SingleDayRefusal)) : t(manualRefusalMessageKey(code as ManualRefusal));
}

/**
 * STORY 22.3 (UX-DR88): *Pojedinačni dani*, *Moj turnus*'s third block — one
 * date set to a shift, a day off, or back to the turnus. As every fact card
 * (story 7.11), the header's button opens the card's own dialog, so no form is
 * mounted while it is closed; *Što se mijenja* and the erasure confirmation
 * are dialogs of their own. Everything it decides is `useSingleDay`'s and
 * `single-cell`'s; the write is *Ručni raspored*'s (0077).
 */
export function SingleDayCard({ day }: { readonly day: SingleDay }): ReactNode {
  const dialogsOpen = day.formOpen || day.checked !== null || day.erasures.shown !== null;

  return (
    <Card className="min-w-0">
      <section aria-labelledby={HEADING_ID} className="min-w-0">
        <CardHeader className="flex-row flex-wrap items-center gap-3">
          <CardTitle asChild>
            <h2 id={HEADING_ID}>{t('mojTurnus.day.title')}</h2>
          </CardTitle>
          <Button ref={day.opener} className="ml-auto h-11" type="button" variant="outline" disabled={day.pending} onClick={day.openForm}>
            {t('mojTurnus.day.open')}
          </Button>
        </CardHeader>
        <CardContent className="grid gap-3">
          <p className="text-sm text-muted-foreground">{t('mojTurnus.day.hint')}</p>
          {!day.saved || dialogsOpen ? null : (
            <p role="status" className="text-sm text-muted-foreground">
              {t('mojTurnus.day.saved')}
            </p>
          )}
          {dialogsOpen || day.refusal === null ? null : <Notice role="alert">{refusalText(day.refusal)}</Notice>}
          {dialogsOpen || !day.unchecked ? null : <Notice role="alert">{t('mojTurnus.day.error.unchecked')}</Notice>}
        </CardContent>
      </section>
      <SingleDayForm day={day} />
      <SingleDayPreview day={day} />
      <SingleDayErasures day={day} />
    </Card>
  );
}

/** The form: the date, then what it holds. Both empty until chosen. */
function SingleDayForm({ day }: { readonly day: SingleDay }): ReactNode {
  const gate = useWriteGate();

  return (
    <Dialog
      open={day.formOpen}
      dismissible={!day.pending}
      onOpenChange={(next) => {
        if (!next) day.closeForm();
      }}
      aria-labelledby={DIALOG_HEADING_ID}
    >
      {day.formOpen ? (
        <>
          <DialogHeader closeLabel={t('mojTurnus.day.close')} onClose={day.closeForm}>
            <DialogTitle id={DIALOG_HEADING_ID}>{t('mojTurnus.day.title')}</DialogTitle>
            <DialogDescription>{t('mojTurnus.day.lede')}</DialogDescription>
          </DialogHeader>
          <form
            noValidate
            className="grid gap-5"
            onSubmit={(event) => {
              event.preventDefault();
              if (!gate.online) return;
              void day.next();
            }}
          >
            <div className="grid min-w-0 gap-2">
              <Label htmlFor={DATE_ID}>{t('mojTurnus.day.date')}</Label>
              <Input
                ref={day.dateField}
                id={DATE_ID}
                type="date"
                value={day.date}
                readOnly={day.pending}
                onChange={(event) => {
                  day.chooseDate(event.currentTarget.value);
                }}
                aria-describedby={day.refusal === null ? undefined : ERROR_ID}
                className="h-11 min-w-0"
              />
            </div>
            <div className="grid min-w-0 gap-2">
              <Label htmlFor={VALUE_ID}>{t('mojTurnus.day.value')}</Label>
              <Select
                id={VALUE_ID}
                className="h-11"
                value={day.choice}
                disabled={day.pending}
                onChange={(event) => {
                  day.choose(event.currentTarget.value);
                }}
              >
                <option value={SINGLE_DAY_UNCHOSEN} disabled>
                  {t('mojTurnus.day.choose')}
                </option>
                {day.types.map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.name}
                  </option>
                ))}
                <option value={SINGLE_DAY_OFF}>{t('mojTurnus.day.off')}</option>
                <option value={SINGLE_DAY_CLEAR}>{t('mojTurnus.day.clear')}</option>
              </Select>
              <p className="text-sm text-muted-foreground">{t('mojTurnus.day.clearHint')}</p>
            </div>
            {day.refusal === null ? null : (
              <Notice id={ERROR_ID} role="alert">
                {refusalText(day.refusal)}
              </Notice>
            )}
            {day.unchecked ? <Notice role="alert">{t('mojTurnus.day.error.unchecked')}</Notice> : null}
            <OfflineWriteNote gate={gate} />
            <DialogFooter>
              <Button className="h-11" type="button" variant="outline" disabled={day.pending} onClick={day.closeForm}>
                {t('mojTurnus.day.dismiss')}
              </Button>
              <Button
                ref={day.nextButton}
                className="h-11 aria-disabled:opacity-50"
                type="submit"
                disabled={day.pending}
                aria-disabled={gate.disabled}
                aria-describedby={gate.describedBy()}
                aria-busy={day.pending}
              >
                {t('mojTurnus.day.next')}
              </Button>
            </DialogFooter>
          </form>
        </>
      ) : null}
    </Dialog>
  );
}

/** *Što se mijenja*: what the fresh check derived for the day. */
function SingleDayPreview({ day }: { readonly day: SingleDay }): ReactNode {
  const gate = useWriteGate();
  const checked = day.checked;

  return (
    <Dialog
      open={checked !== null}
      dismissible={!day.pending}
      onOpenChange={(next) => {
        if (!next) day.closePreview();
      }}
      aria-labelledby={PREVIEW_HEADING_ID}
    >
      {checked === null ? null : (
        <>
          <DialogHeader closeLabel={t('mojTurnus.day.close')} onClose={day.closePreview}>
            <DialogTitle id={PREVIEW_HEADING_ID}>{t('rasporedOsobe.preview.title')}</DialogTitle>
          </DialogHeader>
          <div className="grid max-h-[60svh] gap-4 overflow-y-auto">
            <ManualPreviewBody preview={checked.preview} />
            <ShortStaffedBlock report={checked.shortStaffed} />
          </div>
          <OfflineWriteNote gate={gate} />
          <DialogFooter>
            <Button className="h-11" type="button" variant="outline" disabled={day.pending} onClick={day.closePreview}>
              {t('rasporedOsobe.preview.back')}
            </Button>
            <Button
              ref={day.confirmButton}
              className="h-11 aria-disabled:opacity-50"
              type="button"
              disabled={day.pending}
              aria-disabled={gate.disabled}
              aria-describedby={gate.describedBy()}
              aria-busy={day.pending}
              onClick={() => {
                if (!gate.online) return;
                void day.confirm();
              }}
            >
              {t('rasporedOsobe.preview.save')}
            </Button>
          </DialogFooter>
        </>
      )}
    </Dialog>
  );
}

/** THE SAVE'S ERASURE DIALOG (AD-5): the shared `ErasureDialog`, as *Ručni raspored*'s. */
function SingleDayErasures({ day }: { readonly day: SingleDay }): ReactNode {
  const gate = useWriteGate();
  const shown = day.erasures.shown;

  if (shown === null) return null;

  return (
    <ErasureDialog
      saveButton={day.erasuresSave}
      id={ERASURES_ID}
      rows={shown.rows}
      changed={shown.changed}
      decisions={day.erasures.decisions}
      busy={day.pending}
      firstErasure={day.erasures.firstErasure}
      copy={memberErasureCopyOf(shown.rows, t('rasporedOsobe.preview.save'))}
      scrollRows
      gate={gate}
      onDecide={day.erasures.decide}
      onBack={day.erasures.close}
      onSave={() => {
        void day.confirmErasures(shown);
      }}
    />
  );
}
