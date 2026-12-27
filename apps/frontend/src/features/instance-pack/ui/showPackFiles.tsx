import type { Instance } from '@/features/instance';

import { showDialog } from '@/shared/dialogs';

import { PackFilesDialog } from './PackFilesDialog';

export const showPackFiles = (instanceId: Instance['id']) =>
  showDialog('pack-files', PackFilesDialog, { instanceId });
