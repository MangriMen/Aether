import type { Instance } from '@/features/instance';
import type { TFunction } from '@/shared/i18n';

import { showDialog } from '@/shared/dialogs';
import { Button, closeToast, showToast } from '@/shared/ui-kit';

import { PackFilesDialog } from './PackFilesDialog';

/** The toast each instance has up: the next update, and the dialog, make it out of date. */
const toasts = new Map<Instance['id'], number>();

const closePackFilesLeft = (instanceId: Instance['id']) => {
  const toast = toasts.get(instanceId);

  if (toast !== undefined) {
    toasts.delete(instanceId);
    closeToast(toast);
  }
};

export const showPackFiles = (instanceId: Instance['id']) => {
  closePackFilesLeft(instanceId);
  showDialog('pack-files', PackFilesDialog, { instanceId });
};

export interface ShowPackFilesLeftParams {
  instanceId: Instance['id'];
  instanceName: string;
  count: number;
  t: TFunction;
}

/** Stays until closed, as an update takes a while; the texts are functions to follow the language. */
export const showPackFilesLeft = ({
  instanceId,
  instanceName,
  count,
  t,
}: ShowPackFilesLeftParams) => {
  closePackFilesLeft(instanceId);

  const id = showToast({
    title: () => t('instance.packFiles.differ', { count }),
    description: instanceName,
    action: () => (
      <Button
        size='sm'
        variant='secondary'
        class='w-fit'
        onClick={() => showPackFiles(instanceId)}
      >
        {t('instance.packFiles.choose')}
      </Button>
    ),
    persistent: true,
    onDismiss: () => toasts.delete(instanceId),
  });

  toasts.set(instanceId, id);
};
