import type { DialogRootProps } from '@kobalte/core/dialog';

import {
  createEffect,
  createSignal,
  onCleanup,
  type Component,
} from 'solid-js';

import { getTranslatedError, isLauncherError } from '@/features/errors';
import { useTranslation } from '@/shared/i18n';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui-kit';

import { useCreateOfflineAccount } from '../api/accountQueries';
import { isAuthValidationError } from '../model/accountError';
import { CreateOfflineAccountForm } from './CreateOfflineAccountForm';

export type CreateOfflineAccountDialogProps = DialogRootProps;

export const CreateOfflineAccountDialog: Component<
  CreateOfflineAccountDialogProps
> = (props) => {
  const [{ t }] = useTranslation();

  const createOfflineAccount = useCreateOfflineAccount();

  const [externalErrors, setExternalErrors] = createSignal<
    Record<string, string> | undefined
  >(undefined);

  // A closed global dialog is removed, and its late success must not close the one opened after it.
  let isRemoved = false;
  onCleanup(() => {
    isRemoved = true;
  });

  const handleCreate = async (username: string) => {
    try {
      await createOfflineAccount.mutate(username);

      if (!isRemoved) {
        closeDialog();
      }
    } catch (err) {
      if (
        isLauncherError(err) &&
        err.type === 'auth' &&
        isAuthValidationError(err.payload)
      ) {
        setExternalErrors({ username: getTranslatedError(err, t) });
      }
    }
  };

  const closeDialog = () => {
    props.onOpenChange?.(false);
  };

  const resetExternalErrors = () => {
    setExternalErrors(undefined);
  };

  createEffect(
    () => props.open,
    (open) => {
      if (!open) {
        resetExternalErrors();
      }
    },
  );

  return (
    <Dialog {...props}>
      <DialogContent class='max-w-80'>
        <DialogHeader>
          <DialogTitle>{t('createOfflineAccount.title')}</DialogTitle>
        </DialogHeader>
        <CreateOfflineAccountForm
          onCreate={handleCreate}
          onCancel={closeDialog}
          externalErrors={externalErrors()}
          onClearErrors={resetExternalErrors}
          isLoading={createOfflineAccount.isPending}
        />
      </DialogContent>
    </Dialog>
  );
};
