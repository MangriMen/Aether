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
      <DialogContent variant='warning' class='grid-cols-[minmax(0,1fr)]'>
        <DialogHeader>
          <DialogTitle class='pr-8 leading-snug'>
            {t('plugin.forceEnableTitle')}
          </DialogTitle>
          {/* Who asks: the label keeps the id beside the name. */}
          <p class='text-sm font-medium wrap-anywhere max-h-20 overflow-y-auto'>
            {props.pluginName}
          </p>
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
