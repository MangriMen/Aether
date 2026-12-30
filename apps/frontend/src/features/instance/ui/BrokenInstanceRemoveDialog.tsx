import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { CombinedDialog, type CombinedDialogProps } from '@/shared/ui-kit';
import { isNil } from '@/shared/utils';

import type { BrokenInstance } from '../model/brokenInstance';

export type BrokenInstanceRemoveDialogProps = {
  instance: BrokenInstance;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: ComponentProps<'button'>['onClick'];
  onCloseAutoFocus?: CombinedDialogProps['onCloseAutoFocus'];
};

/** The question before a damaged instance is deleted: it says what goes with it. */
export const BrokenInstanceRemoveDialog: Component<
  BrokenInstanceRemoveDialogProps
> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <CombinedDialog
      variant='destructive'
      open={props.open}
      onOpenChange={props.onOpenChange}
      header={t('instance.broken.removeTitle', { id: props.instance.id })}
      description={
        isNil(props.instance.dir)
          ? t('instance.broken.removeRecord')
          : t('instance.broken.removeFolder')
      }
      buttonOkVariant='destructive'
      buttonOkText={t('common.remove')}
      onOk={props.onConfirm}
      onCancel={() => props.onOpenChange(false)}
      onCloseAutoFocus={props.onCloseAutoFocus}
    />
  );
};
