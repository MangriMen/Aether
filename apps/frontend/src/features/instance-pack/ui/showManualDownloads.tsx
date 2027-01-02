import { askInDialog } from '@/shared/dialogs';

import {
  ManualDownloadsDialog,
  type ManualDownloadsDialogProps,
} from './ManualDownloadsDialog';

/** Sends the user for the files. Resolves with whether the update is to go on with them. */
export const showManualDownloads = async (
  needed: Pick<
    ManualDownloadsDialogProps,
    'instanceId' | 'instanceName' | 'files' | 'details'
  >,
): Promise<boolean> => {
  const isContinued = await askInDialog<boolean, ManualDownloadsDialogProps>(
    ManualDownloadsDialog,
    (answer) => ({ ...needed, onAnswer: answer }),
  );

  return isContinued ?? false;
};
