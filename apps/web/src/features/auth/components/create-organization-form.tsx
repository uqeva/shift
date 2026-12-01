import type { ReactNode } from 'react';

import { OfflineWriteNote } from '@/components/offline-write-note';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Notice } from '@/components/ui/notice';
import { Select } from '@/components/ui/select';
import type { CreateOrganizationScreenState } from '@/features/auth/hooks/use-create-organization';
import {
  ADMIN_NAME_MISSING,
  ALLOWANCE_INVALID,
  ALLOWANCE_MAX_LENGTH,
  CREATE_ELEMENT_IDS,
  CREATE_FIELD_IDS,
  LEAVE_START_DAY_OPTIONS,
  LEAVE_START_MISSING,
  LEAVE_START_MONTH_OPTIONS,
  NOTHING_CHOSEN,
  TIMEZONE_UNCONFIRMED,
  describedByOf,
  organizationRefusalMessageKey,
} from '@/features/auth/services/create-organization';
import { t } from '@/lib/i18n';
import { useWriteGate } from '@/lib/offline/use-write-gate';
import { NAME_MAX_LENGTH } from '@/utils/name';

/**
 * Step 1, *Tvoji podaci* (story 19.3, UX-DR66; personal since story 22.1,
 * UX-DR86, AD-23 as amended): one card and one *Stvori svoj račun*, no
 * *Preskoči*. The person's name, the zone, the leave year start and the leave
 * days; no organization name, slug or type (the database names the personal
 * account after the person and generates its slug). Nothing is pre-filled or
 * pre-selected: the zone is proposed from the device and counts only once
 * confirmed, the locale is read-only.
 */
export function CreateOrganizationForm({
  screen,
  email,
}: {
  readonly screen: CreateOrganizationScreenState;
  readonly email: string;
}): ReactNode {
  const gate = useWriteGate();
  const refused = (refusal: (typeof screen.refusals)[number]): boolean => screen.refusals.includes(refusal);
  const describedBy = (refusal: (typeof screen.refusals)[number], ...hints: string[]): string | undefined =>
    describedByOf([refused(refusal) ? CREATE_ELEMENT_IDS.refusal : null, ...hints]);

  return (
    <form
      method="post"
      noValidate
      onSubmit={(event) => {
        if (!gate.online) {
          event.preventDefault();
          return;
        }
        void screen.submit(event);
      }}
      className="grid gap-6"
    >
      <Card className="w-full min-w-0">
        <CardContent className="grid gap-5 pt-6">
          <div className="grid gap-2">
            <Label htmlFor={CREATE_FIELD_IDS.ADMIN_NAME_MISSING}>{t('signup.setup.adminName')}</Label>
            <Input
              id={CREATE_FIELD_IDS.ADMIN_NAME_MISSING}
              name="admin-name"
              autoComplete="name"
              maxLength={NAME_MAX_LENGTH}
              value={screen.adminName}
              onChange={screen.adminNameInput}
              aria-invalid={refused(ADMIN_NAME_MISSING)}
              aria-describedby={describedBy(ADMIN_NAME_MISSING)}
              className="h-11"
            />
          </div>
          <TimezoneField screen={screen} describedBy={describedBy(TIMEZONE_UNCONFIRMED, CREATE_ELEMENT_IDS.timezoneHint)} />
          <div className="grid gap-2">
            <p className="text-sm font-medium">{t('signup.setup.locale')}</p>
            <p>{t('signup.setup.localeValue')}</p>
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">{t('signup.setup.leaveStart')}</legend>
            <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3">
              <div className="grid min-w-0 gap-1">
                <Label htmlFor={CREATE_FIELD_IDS.LEAVE_START_MISSING}>{t('signup.setup.leaveDay')}</Label>
                <Select
                  id={CREATE_FIELD_IDS.LEAVE_START_MISSING}
                  name="leave-year-start-day"
                  value={screen.leaveDay}
                  onChange={screen.leaveDayChosen}
                  aria-invalid={refused(LEAVE_START_MISSING)}
                  aria-describedby={describedBy(LEAVE_START_MISSING)}
                  className="h-11"
                >
                  <option value={NOTHING_CHOSEN}>{t('signup.setup.choose')}</option>
                  {LEAVE_START_DAY_OPTIONS.map((day) => (
                    <option key={day} value={day}>
                      {day}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="grid min-w-0 gap-1">
                <Label htmlFor={CREATE_ELEMENT_IDS.leaveMonth}>{t('signup.setup.leaveMonth')}</Label>
                <Select
                  id={CREATE_ELEMENT_IDS.leaveMonth}
                  name="leave-year-start-month"
                  value={screen.leaveMonth}
                  onChange={screen.leaveMonthChosen}
                  aria-invalid={refused(LEAVE_START_MISSING)}
                  aria-describedby={describedBy(LEAVE_START_MISSING)}
                  className="h-11"
                >
                  <option value={NOTHING_CHOSEN}>{t('signup.setup.choose')}</option>
                  {LEAVE_START_MONTH_OPTIONS.map((month) => (
                    <option key={month.value} value={month.value}>
                      {month.label}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          </fieldset>
          <div className="grid gap-2">
            <Label htmlFor={CREATE_FIELD_IDS.ALLOWANCE_INVALID}>{t('signup.setup.allowance')}</Label>
            <Input
              id={CREATE_FIELD_IDS.ALLOWANCE_INVALID}
              name="admin-leave-allowance"
              inputMode="numeric"
              maxLength={ALLOWANCE_MAX_LENGTH}
              value={screen.allowance}
              onChange={screen.allowanceInput}
              aria-invalid={refused(ALLOWANCE_INVALID)}
              aria-describedby={describedBy(ALLOWANCE_INVALID, CREATE_ELEMENT_IDS.allowanceHint)}
              className="h-11"
            />
            <p id={CREATE_ELEMENT_IDS.allowanceHint} className="text-sm text-muted-foreground">
              {t('signup.setup.allowanceHint')}
            </p>
          </div>
          <p className="min-w-0 break-words text-sm">{t('signup.setup.signedInAs', { email })}</p>
        </CardContent>
      </Card>
      {screen.refusals.length === 0 ? null : (
        <Notice id={CREATE_ELEMENT_IDS.refusal} role="alert" className="grid gap-1">
          {screen.refusals.map((refusal) => (
            <span key={refusal}>{t(organizationRefusalMessageKey(refusal))}</span>
          ))}
        </Notice>
      )}
      {screen.failure === null ? null : <Notice role="alert">{t(screen.failure)}</Notice>}
      <OfflineWriteNote gate={gate} />
      <Button
        type="submit"
        className="h-11 w-full aria-disabled:opacity-50"
        aria-disabled={gate.disabled || screen.pending}
        aria-describedby={gate.describedBy()}
        aria-busy={screen.pending}
      >
        {screen.pending ? t('signup.setup.pending') : t('signup.setup.submit')}
      </Button>
    </form>
  );
}

/**
 * *Vremenska zona* (D11): the device's zone with *Potvrdi* and *Odaberi
 * drugu*, or, once another is wanted or the device names none, a list with
 * nothing selected. Locked afterwards, and the hint says so.
 */
function TimezoneField({
  screen,
  describedBy,
}: {
  readonly screen: CreateOrganizationScreenState;
  readonly describedBy: string | undefined;
}): ReactNode {
  const { proposedZone, timezone, choosingZone, zones } = screen;

  return (
    <div className="grid gap-2">
      {choosingZone || proposedZone === null ? (
        <>
          <Label htmlFor={CREATE_FIELD_IDS.TIMEZONE_UNCONFIRMED}>{t('signup.setup.timezone')}</Label>
          <Select
            id={CREATE_FIELD_IDS.TIMEZONE_UNCONFIRMED}
            name="timezone"
            value={timezone ?? NOTHING_CHOSEN}
            onChange={screen.zoneChosen}
            aria-invalid={screen.refusals.includes(TIMEZONE_UNCONFIRMED) || screen.zoneRefused}
            aria-describedby={describedBy}
            className="h-11"
          >
            <option value={NOTHING_CHOSEN}>{t('signup.setup.choose')}</option>
            {zones.map((zone) => (
              <option key={zone} value={zone}>
                {zone}
              </option>
            ))}
          </Select>
        </>
      ) : (
        <>
          <p className="text-sm font-medium">{t('signup.setup.timezone')}</p>
          <p className="min-w-0 break-words">
            {timezone === null
              ? t('signup.setup.timezoneDevice', { zone: proposedZone })
              : t('signup.setup.timezoneConfirmed', { zone: timezone })}
          </p>
          <div className="flex flex-wrap gap-3">
            {timezone === null ? (
              <Button
                id={CREATE_FIELD_IDS.TIMEZONE_UNCONFIRMED}
                type="button"
                variant="outline"
                className="h-11"
                aria-describedby={describedBy}
                onClick={screen.confirmZone}
              >
                {t('signup.setup.timezoneConfirm')}
              </Button>
            ) : null}
            <Button type="button" variant="ghost" className="h-11" onClick={screen.chooseOtherZone}>
              {t('signup.setup.timezoneChoose')}
            </Button>
          </div>
        </>
      )}
      <p id={CREATE_ELEMENT_IDS.timezoneHint} className="text-sm text-muted-foreground">
        {t('signup.setup.timezoneHint')}
      </p>
    </div>
  );
}
