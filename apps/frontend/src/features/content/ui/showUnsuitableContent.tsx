import type { Instance } from '@/features/instance';

import { showDialog } from '@/shared/dialogs';

import {
  UnsuitableContentDialog,
  type UnsuitableContentDialogProps,
} from './UnsuitableContentDialog';

/** One id, so that one such dialog is open at a time. */
export const UNSUITABLE_CONTENT_DIALOG = 'unsuitableContent';

export const showUnsuitableContent = ({
  instance,
  ...props
}: Omit<UnsuitableContentDialogProps, 'instance'> & {
  instance: Pick<Instance, 'name' | 'gameVersion' | 'loader'>;
}) =>
  showDialog(UNSUITABLE_CONTENT_DIALOG, UnsuitableContentDialog, {
    ...props,
    // Only what the dialog reads, as plain values: the instance is a store.
    instance: {
      name: instance.name,
      gameVersion: instance.gameVersion,
      loader: instance.loader,
    },
  });
