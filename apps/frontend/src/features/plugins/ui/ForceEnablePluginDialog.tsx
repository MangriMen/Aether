import type { DialogRootProps } from '@kobalte/core/dialog';
import type { Component } from 'solid-js';

import IconMdiAlertOutline from '~icons/mdi/alert-outline';
import { omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui-kit';

export type ForceEnablePluginDialogProps = DialogRootProps & {
  pluginName: string;
  onConfirm: () => void;
};

export const ForceEnablePluginDialog: Component<
  ForceEnablePluginDialogProps
> = (props) => {
  const others = omit(props, 'pluginName', 'onConfirm');

  const [{ t }] = useTranslation();

  const handleConfirm = () => {
    props.onConfirm();
  };

  return (
    <Dialog {...others}>
      <DialogContent variant='warning'>
        <DialogHeader>
          <DialogTitle>{t('plugin.forceEnableTitle')}</DialogTitle>
          <DialogDescription>
            {t('plugin.forceEnableDescription')}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant='outline' onClick={() => props.onOpenChange?.(false)}>
            {t('plugin.forceEnableCancel')}
          </Button>
          <Button
            variant='warning'
            leadingIcon={IconMdiAlertOutline}
            onClick={handleConfirm}
          >
            {t('plugin.forceEnableConfirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
