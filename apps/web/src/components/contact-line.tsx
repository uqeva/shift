import type { ReactNode } from 'react';

import { contactEmail, contactHrefOf } from '@/lib/contact';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/**
 * STORY 22.2 (UX-DR86, UX-DR87; AD-29, P-7): the one quiet line *Za tvrtke i
 * organizacije: javi nam se*, where a personal account would reach for a team
 * or an organization's feature, and on `/registracija`.
 *
 * A `mailto:` to the build's contact address (`@/lib/contact`); a build with
 * none (`VITE_CONTACT_EMAIL` unset, never in production) shows the words as
 * plain text, never a link to nowhere. The address itself is never drawn: the
 * mail client names it.
 */
export function ContactLine({ className }: { readonly className?: string }): ReactNode {
  const address = contactEmail();

  return (
    <p className={cn('min-w-0 break-words', className)}>
      {address === null ? (
        t('signup.business')
      ) : (
        <a
          href={contactHrefOf(address)}
          className="inline-flex min-h-11 items-center font-medium underline underline-offset-4"
        >
          {t('signup.business')}
        </a>
      )}
    </p>
  );
}
