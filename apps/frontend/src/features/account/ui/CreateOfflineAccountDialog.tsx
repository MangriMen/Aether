import type { DialogRootProps } from '@kobalte/core/dialog';

import { type Component } from 'solid-js';

import { getTranslatedError, isLauncherError } from '@/features/errors';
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

export type CreateOfflineAccountDialogProps = DialogRootProps;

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

      if (!isRemoved()) {
        closeDialog();
      }
    } catch (err) {
      if (
        isLauncherError(err) &&
        err.type === 'auth' &&
        isAuthValidationError(err.payload)
      ) {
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
