import { useQuery } from '@tanstack/react-query';

import { isPersonalAccount } from '@/features/auth/services/session-destination';
import { organizationSnapshotQueryOptions, organizationTable } from '@/features/organization/services/snapshot';

/**
 * STORY 22.2 (AD-29): whether the signed-in account is a personal account,
 * for a component that draws one word differently in personal mode (a cell's
 * `bez tima`, a duty's team). The organization snapshot's one query (the
 * chrome reads the same key, so this is a cache read on every signed-in
 * screen), decided by {@link isPersonalAccount}.
 *
 * `false` while the snapshot is unread or unreadable: an organization's words,
 * never a guess.
 */
export function usePersonalAccount(): boolean {
  const read = useQuery(organizationSnapshotQueryOptions(organizationTable));
  const answer = read.data;

  return isPersonalAccount(answer !== undefined && answer.ok ? answer.snapshot : null);
}
