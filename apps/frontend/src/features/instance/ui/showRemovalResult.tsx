import type { TFunction } from '@/shared/i18n';

import { describeError, showError } from '@/features/errors';
import { showToast } from '@/shared/ui-kit';

import type { RemovalBlock } from '../model/runningInstances';

/** Why one of several has stayed: busy or another one at its turn, or refused. */
export type RemovalFailure = { name: string } & (
  | { block: RemovalBlock | 'changed'; error?: undefined }
  | { block?: undefined; error: unknown }
);

export type RemovalResult = {
  removed: number;
  total: number;
  failures: readonly RemovalFailure[];
};

/** A toast does not scroll: with more names it would not fit the window. */
const NAMES_IN_TOAST = 10;

const getNamesText = (
  failures: readonly RemovalFailure[],
  t: TFunction,
): string => {
  const names = failures
    .slice(0, NAMES_IN_TOAST)
    .map(({ name }) => name)
    .join(', ');
  const rest = failures.length - NAMES_IN_TOAST;

  return rest > 0
    ? `${names} ${t('home.selection.andMore', { count: rest })}`
    : names;
};

/** The one toast at the end of a removal of several. */
export const showRemovalResult = (
  { removed, total, failures }: RemovalResult,
  t: TFunction,
) => {
  const title =
    removed === total
      ? t('home.selection.removed', { count: removed })
      : t('home.selection.removedOf', { removed, total });
  const first = failures[0];

  // Also one that was stopped: nothing has failed, and it leaves on its own.
  if (!first) {
    showToast({ title, variant: removed === total ? 'success' : 'default' });
    return;
  }

  const reason = first.block
    ? t(`home.selection.blocks.${first.block}`)
    : describeError(first.error, t);

  showError({
    title,
    description:
      failures.length === 1
        ? t('home.selection.notRemovedOne', { name: first.name, reason })
        : [
            t('home.selection.notRemoved', {
              names: getNamesText(failures, t),
            }),
            t('home.selection.firstReason', { name: first.name, reason }),
          ].join(' '),
    err: first.error,
    t,
    // It names what is still there: it waits to be read.
    persistent: true,
  });
};
