import type { Instance } from '@/features/instance';
import type { TFunction } from '@/shared/i18n';

import { showError } from '@/features/errors';
import { Button } from '@/shared/ui-kit';

import { createInstanceToasts } from '../lib/createInstanceToasts';

/** The next launch and the update make a toast out of date. */
const toasts = createInstanceToasts(showError);

export const closePackUpdateFailed = toasts.close;

export interface ShowPackUpdateFailedParams {
  instanceId: Instance['id'];
  instanceName: string;
  err: unknown;
  /** The update needs files only the user can download: shows which. */
  onShowDownloads: (() => void) | undefined;
  t: TFunction;
}

/** Stays until closed: the game, which starts all the same, covers it at first. */
export const showPackUpdateFailed = ({
  instanceId,
  instanceName,
  err,
  onShowDownloads,
  t,
}: ShowPackUpdateFailedParams) => {
  toasts.show(instanceId, {
    title: () => t('instance.updateBeforeLaunchError', { name: instanceName }),
    err,
    buttons: onShowDownloads
      ? () => (
          <Button
            size='sm'
            variant='secondary'
            class='w-fit'
            onClick={onShowDownloads}
          >
            {t('instance.manualDownloads.show')}
          </Button>
        )
      : undefined,
    t,
  });
};
