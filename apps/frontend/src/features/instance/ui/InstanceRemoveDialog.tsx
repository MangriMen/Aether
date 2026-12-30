import type { Component } from 'solid-js';

import { Show } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import {
  CombinedDialog,
  CombinedTooltip,
  type CombinedDialogProps,
} from '@/shared/ui-kit';

import type { Instance } from '../model/instance';

import { isInstalled } from '../model/installStage';

export type InstanceRemoveDialogProps = {
  instance: Instance;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  onCloseAutoFocus?: CombinedDialogProps['onCloseAutoFocus'];
};

/** The question before an instance is deleted. */
export const InstanceRemoveDialog: Component<InstanceRemoveDialogProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  return (
    <CombinedDialog
      variant='destructive'
      open={props.open}
      onOpenChange={props.onOpenChange}
      header={
        <CombinedTooltip
          label={props.instance.name}
          as='span'
          class='line-clamp-2'
        >
          {t('instance.removeTitle', { name: props.instance.name })}
        </CombinedTooltip>
      }
      description={
        <>
          {t('instance.removeDescription')}
          <Show when={!isInstalled(props.instance.installStage)}>
            <span class='mt-2 block'>{t('instance.removeUnfinished')}</span>
          </Show>
        </>
      }
      buttonOkVariant='destructive'
      buttonOkText={t('common.remove')}
      onOk={() => props.onConfirm()}
      onCancel={() => props.onOpenChange(false)}
      onCloseAutoFocus={props.onCloseAutoFocus}
    />
  );
};
