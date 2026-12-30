import { showDialog } from '@/shared/dialogs';

import {
  InstallPreviewDialog,
  type InstallPreviewDialogProps,
} from './InstallPreviewDialog';

/** One id, so that one such dialog is open at a time. */
export const INSTALL_PREVIEW_DIALOG = 'installPreview';

export const showInstallPreview = (props: InstallPreviewDialogProps) =>
  showDialog(INSTALL_PREVIEW_DIALOG, InstallPreviewDialog, props);
