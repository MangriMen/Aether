import type { DialogRootProps } from '@kobalte/core/dialog';

import { onFlush, type Component } from 'solid-js';

import { getTranslatedError } from '@/features/errors';
import { useTranslation } from '@/shared/i18n';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui-kit';
import { createIsDisposed } from '@/shared/utils';

import { useCreateOfflineAccount } from '../api/accountQueries';
import { isAuthValidationError } from '../model/accountError';
import { CreateOfflineAccountForm } from './CreateOfflineAccountForm';

export type CreateOfflineAccountDialogProps = DialogRootProps & {
  /** Not called for a dialog the user has closed: what waited for the account is off. */
  onCreated?: () => void;
};

export const CreateOfflineAccountDialog: Component<
  CreateOfflineAccountDialogProps
> = (props) => {
  const [{ t }] = useTranslation();

  const createOfflineAccount = useCreateOfflineAccount();

  // A closed global dialog is removed, and its late success must not close the one opened after it.
  const isRemoved = createIsDisposed();

  const handleCreate = async (username: string) => {
    try {
      await createOfflineAccount.mutate(username);

      if (!isRemoved() && props.open !== false) {
        const onCreated = props.onCreated;
        closeDialog();

        // A mutation holds the writes before it: the dialog would stay until the launch ends.
        if (onCreated) {
          onFlush(onCreated);
        }
      }
    } catch (err) {
      if (isAuthValidationError(err)) {
        return getTranslatedError(err, t);
      }
    }
  };

  const closeDialog = () => {
    props.onOpenChange?.(false);
  };

  return (
    <Dialog {...props}>
      <DialogContent class='max-w-80'>
        <DialogHeader>
          <DialogTitle>{t('createOfflineAccount.title')}</DialogTitle>
        </DialogHeader>
        <CreateOfflineAccountForm
          onCreate={handleCreate}
          onCancel={closeDialog}
          isLoading={createOfflineAccount.isPending}
        />
      </DialogContent>
    </Dialog>
  );
};
