import type { Instance } from '@/features/instance';
import type { TFunction } from '@/shared/i18n';

import { showDialog } from '@/shared/dialogs';
import { Button, showToast } from '@/shared/ui-kit';

import { createInstanceToasts } from '../lib/createInstanceToasts';
import { PackFilesDialog } from './PackFilesDialog';

/** The next update, and the dialog, make a toast out of date. */
const toasts = createInstanceToasts(showToast);

export const showPackFiles = (instanceId: Instance['id']) => {
  toasts.close(instanceId);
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
  toasts.show(instanceId, {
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
  });
};
