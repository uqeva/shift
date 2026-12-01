import type { ReactNode, Ref } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Plus } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';
import { SectionNumber } from '@/components/ui/section-number';
import { ShiftTypeTable } from '@/features/shift-types/components/shift-type-table';
import type { ShiftTypeListScreen } from '@/features/shift-types/hooks/use-shift-type-list';
import { shiftTypesMessageKey, shiftTypesRetryMessageKey } from '@/features/shift-types/services/list';
import { shiftTypeSavedMessageKey, shiftTypeWriteMessageKey } from '@/features/shift-types/services/write';
import { t } from '@/lib/i18n';
import { keepFocusOnAlert } from '@/utils/retry-focus';

const SKELETON_ROWS = [0, 1, 2];

/**
 * SECTION 1, the shift types, as the builder places it: beside the pattern
 * from `lg` up, stacked above it below. The add opens from the card's own
 * header; the archived types follow in a card of their own.
 */
export function ShiftTypeListSection({
  screen,
  heading = t('rotation.shiftTypes.heading'),
  add,
}: {
  readonly screen: ShiftTypeListScreen;
  /** STORY 22.3: the section's name (*Moje smjene* on *Moj turnus*). */
  readonly heading?: string;
  /**
   * STORY 22.3: the header's add, when a page opens its own form (*Moj
   * turnus*'s several-at-once form); without it, the single add dialog.
   */
  readonly add?: { readonly label: string; readonly open: () => void; readonly opener: Ref<HTMLButtonElement> };
}): ReactNode {
  const { adding, saved, failure, refusal, loading, list, openAdding } = screen;

  return (
    <div className="grid min-w-0 gap-6">
      {/* THE ADD'S OUTCOME ON THE PAGE once the dialog has closed — the
          confirmation, or a type added without its times — above the
          section it is about. */}
      {adding || saved === null ? null : (
        <Notice role="status">{t(shiftTypeSavedMessageKey(saved))}</Notice>
      )}
      {adding || failure === null ? null : (
        <Notice role="alert">{t(shiftTypeWriteMessageKey(failure))}</Notice>
      )}
      {refusal === null ? null : (
        <div className="grid min-w-0 gap-2">
          <Notice role="alert">{t(shiftTypesMessageKey(refusal))}</Notice>
          {/* STORY 8.2d: no read retry offline; it comes back with the connection.
              If this retry has focus when it goes, `keepFocusOnAlert` moves focus to the alert. */}
          {screen.retryable ? (
            <Button
              ref={keepFocusOnAlert}
              className="h-11 w-full sm:w-auto sm:justify-self-start"
              type="button"
              variant="outline"
              onClick={screen.retry}
            >
              {t(shiftTypesRetryMessageKey(refusal))}
            </Button>
          ) : null}
        </div>
      )}
      {loading ? (
        <div className="grid gap-2">
          {SKELETON_ROWS.map((row) => (
            <div key={row} className="h-11 w-full animate-pulse rounded-md bg-muted" />
          ))}
        </div>
      ) : null}
      {list === null ? null : (
        <Card className="min-w-0">
          <CardHeader className="flex-row flex-wrap items-center gap-3">
            <SectionNumber value={1} />
            <CardTitle asChild>
              <h2>{heading}</h2>
            </CardTitle>
            {/* STATED, AND STATED AT ZERO (UX-DR20). Not a live region. */}
            <Badge variant="secondary">
              {t('rotation.shiftTypes.count', { count: list.active.length })}
            </Badge>
            <Button ref={add?.opener} className="ml-auto h-11" type="button" onClick={add?.open ?? openAdding}>
              <Plus aria-hidden />
              {add?.label ?? t('rotation.shiftTypes.open')}
            </Button>
          </CardHeader>
          {/* STORY 19.4 (UX-DR67, 70): no type in use says the fact and its consequence. */}
          {list.active.length === 0 ? (
            <CardContent className="grid gap-1 border-t p-4 text-sm">
              <p className="font-semibold">{t('rotation.shiftTypes.empty')}</p>
              <p className="text-muted-foreground">{t('rotation.shiftTypes.emptyNext')}</p>
            </CardContent>
          ) : null}
          <ShiftTypeTable label={heading} rows={list.active} />
        </Card>
      )}
      {list === null || list.archived.length === 0 ? null : (
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle asChild>
              <h2>{t('rotation.shiftTypes.archivedHeading')}</h2>
            </CardTitle>
          </CardHeader>
          <ShiftTypeTable label={t('rotation.shiftTypes.archivedHeading')} rows={list.archived} />
        </Card>
      )}
    </div>
  );
}
