import type { Instance } from '@/features/instance';
import type { TFunction } from '@/shared/i18n';

import { Button, showToast } from '@/shared/ui-kit';

import { createInstanceToasts } from '../lib/createInstanceToasts';

/** The next launch and the update make a toast out of date. */
const toasts = createInstanceToasts(showToast);

export const closeOptionalFilesTaken = toasts.close;

export interface ShowOptionalFilesTakenParams {
  instanceId: Instance['id'];
  instanceName: string;
  count: number;
  /** The game runs or is launched: no update can apply a choice. */
  isBlocked: () => boolean;
  isListing: () => boolean;
  onChoose: () => void;
  t: TFunction;
}

/** Stays until closed: the game covers it at first, and has to be over for the update. */
export const showOptionalFilesTaken = ({
  instanceId,
  instanceName,
  count,
  isBlocked,
  isListing,
  onChoose,
  t,
}: ShowOptionalFilesTakenParams) => {
  toasts.show(instanceId, {
    title: () => t('instance.optionalFiles.taken', { count }),
    description: () =>
      t('instance.optionalFiles.takenDescription', { name: instanceName }),
    action: () => (
      <Button
        size='sm'
        variant='secondary'
        class='w-fit'
        disabled={isBlocked()}
        loading={isListing()}
        onClick={onChoose}
      >
        {t('instance.optionalFiles.choose')}
      </Button>
    ),
  });
};
