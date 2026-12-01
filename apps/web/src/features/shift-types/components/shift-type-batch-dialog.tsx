import type { ReactNode } from 'react';

import { OfflineWriteNote } from '@/components/offline-write-note';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Notice } from '@/components/ui/notice';
import { Select } from '@/components/ui/select';
import type { BatchRow, ShiftTypeBatch } from '@/features/shift-types/hooks/use-shift-type-batch';
import {
  SHIFT_TYPE_KINDS,
  batchRefusalMessageKey,
  shiftTypeKindMessageKey,
  shiftTypeWriteMessageKey,
} from '@/features/shift-types/services/write';
import {
  BATCH_HEADING_ID as HEADING_ID,
  batchEndFieldId,
  batchErrorId,
  batchKindFieldId,
  batchNameFieldId,
  batchStartFieldId,
} from '@/features/shift-types/utils/element-ids';
import { t } from '@/lib/i18n';
import { useWriteGate } from '@/lib/offline/use-write-gate';
import { NAME_MAX_LENGTH } from '@/utils/name';
import { NO_TEXT } from '@/utils/text';

/** One row: name, kind, and — for a working kind — its start and end. */
function BatchRowFields({
  batch,
  row,
  position,
}: {
  readonly batch: ShiftTypeBatch;
  readonly row: BatchRow;
  readonly position: number;
}): ReactNode {
  const refusal = batch.refusals.get(row.key) ?? null;
  const errorId = batchErrorId(row.key);
  const describedBy = refusal === null ? undefined : errorId;

  return (
    <fieldset className="grid min-w-0 gap-3 rounded-md border p-3" aria-invalid={refusal !== null}>
      <legend className="px-1 text-sm font-medium">{t('mojTurnus.types.row', { position })}</legend>
      <div className="grid min-w-0 gap-2">
        <Label htmlFor={batchNameFieldId(row.key)}>{t('rotation.shiftTypes.name')}</Label>
        <Input
          id={batchNameFieldId(row.key)}
          type="text"
          maxLength={NAME_MAX_LENGTH}
          value={row.name}
          readOnly={batch.pending}
          aria-describedby={describedBy}
          onChange={(event) => {
            batch.setRow(row.key, { name: event.currentTarget.value });
          }}
          className="h-11 w-full"
        />
      </div>
      <div className="grid min-w-0 gap-2">
        <Label htmlFor={batchKindFieldId(row.key)}>{t('rotation.shiftTypes.kind')}</Label>
        <Select
          id={batchKindFieldId(row.key)}
          className="h-11"
          value={row.kind}
          disabled={batch.pending}
          aria-describedby={describedBy}
          onChange={(event) => {
            batch.setRow(row.key, { kind: event.currentTarget.value });
          }}
        >
          <option value={NO_TEXT} disabled>
            {t('rotation.shiftTypes.kindChoose')}
          </option>
          {SHIFT_TYPE_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {t(shiftTypeKindMessageKey(kind))}
            </option>
          ))}
        </Select>
      </div>
      {batch.working(row) ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid min-w-0 gap-2">
            <Label htmlFor={batchStartFieldId(row.key)}>{t('rotation.shiftTypes.start')}</Label>
            <Input
              id={batchStartFieldId(row.key)}
              type="time"
              value={row.start}
              readOnly={batch.pending}
              aria-describedby={describedBy}
              onChange={(event) => {
                batch.setRow(row.key, { start: event.currentTarget.value });
              }}
              className="h-11 w-full"
            />
          </div>
          <div className="grid min-w-0 gap-2">
            <Label htmlFor={batchEndFieldId(row.key)}>{t('rotation.shiftTypes.end')}</Label>
            <Input
              id={batchEndFieldId(row.key)}
              type="time"
              value={row.end}
              readOnly={batch.pending}
              aria-describedby={describedBy}
              onChange={(event) => {
                batch.setRow(row.key, { end: event.currentTarget.value });
              }}
              className="h-11 w-full"
            />
          </div>
        </div>
      ) : null}
      {refusal === null ? null : (
        <Notice id={errorId} role="alert">
          {t(batchRefusalMessageKey(refusal))}
        </Notice>
      )}
      {batch.rows.length === 1 ? null : (
        <Button
          className="h-11 justify-self-start"
          type="button"
          variant="ghost"
          disabled={batch.pending}
          onClick={() => {
            batch.removeRow(row.key);
          }}
        >
          {t('mojTurnus.types.removeRow', { position })}
        </Button>
      )}
    </fieldset>
  );
}

/**
 * STORY 22.3 (UX-DR88; FR-97, P-5): *Moje smjene*'s form — several shift types
 * in one form and one save, every row empty and no kind chosen. Opened from the
 * list's own header button, so no form is mounted while it is closed. Every
 * rule is `useShiftTypeBatch`'s and `@/features/shift-types/services/write`'s.
 */
export function ShiftTypeBatchDialog({ batch }: { readonly batch: ShiftTypeBatch }): ReactNode {
  const gate = useWriteGate();

  return (
    <Dialog
      open={batch.open}
      dismissible={!batch.pending}
      onOpenChange={(next) => {
        if (!next) batch.closeForm();
      }}
      aria-labelledby={HEADING_ID}
    >
      {batch.open ? (
        <>
          <DialogHeader closeLabel={t('rotation.shiftTypes.close')} onClose={batch.closeForm}>
            <DialogTitle id={HEADING_ID}>{t('mojTurnus.types.heading')}</DialogTitle>
            <DialogDescription>{t('mojTurnus.types.lede')}</DialogDescription>
          </DialogHeader>
          <form
            noValidate
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (!gate.online) return;
              void batch.submit();
            }}
          >
            <div className="grid max-h-[55svh] min-w-0 gap-3 overflow-y-auto">
              {batch.rows.map((row, index) => (
                <BatchRowFields key={row.key} batch={batch} row={row} position={index + 1} />
              ))}
            </div>
            <Button className="h-11 justify-self-start" type="button" variant="outline" disabled={batch.pending} onClick={batch.addRow}>
              {t('mojTurnus.types.addRow')}
            </Button>
            {batch.savedPart === null ? null : (
              <Notice role="status">{t('mojTurnus.types.savedPart', { count: batch.savedPart })}</Notice>
            )}
            {batch.failure === null ? null : <Notice role="alert">{t(shiftTypeWriteMessageKey(batch.failure))}</Notice>}
            <OfflineWriteNote gate={gate} />
            <DialogFooter>
              <Button className="h-11" type="button" variant="outline" disabled={batch.pending} onClick={batch.closeForm}>
                {t('rotation.shiftTypes.cancel')}
              </Button>
              <Button
                className="h-11 aria-disabled:opacity-50"
                type="submit"
                disabled={batch.pending}
                aria-disabled={gate.disabled}
                aria-describedby={gate.describedBy()}
                aria-busy={batch.pending}
              >
                {t('mojTurnus.types.save')}
              </Button>
            </DialogFooter>
          </form>
        </>
      ) : null}
    </Dialog>
  );
}
