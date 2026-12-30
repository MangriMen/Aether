import type { DialogRootProps } from '@kobalte/core/dialog';

import IconMdiDownload from '~icons/mdi/download';
import { omit, type Component } from 'solid-js';

import { cleanPluginText } from '@/features/plugins';
import { useTranslation } from '@/shared/i18n';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogScrollArea,
  DialogTitle,
} from '@/shared/ui-kit';

import type { ProviderId } from '../model/contentItem';
import type { InstallPreview } from '../model/installPreview';

import { DependencyGroups } from './DependencyGroups';

export type InstallPreviewDialogProps = DialogRootProps & {
  /** Of the content to be installed. */
  name: string;
  instanceName: string;
  instanceId: string;
  providerId: ProviderId;
  preview: InstallPreview;
  onInstall: () => void;
  onCloseAutoFocus?: (event: Event) => void;
};

/** Something the content needs is amiss: says what before it is installed. */
export const InstallPreviewDialog: Component<InstallPreviewDialogProps> = (
  props,
) => {
  const others = omit(
    props,
    'name',
    'instanceName',
    'instanceId',
    'providerId',
    'preview',
    'onInstall',
    'onCloseAutoFocus',
  );
  const [{ t }] = useTranslation();

  const handleInstall = () => {
    props.onInstall();
    others.onOpenChange?.(false);
  };

  return (
    <Dialog {...others}>
      <DialogContent onCloseAutoFocus={props.onCloseAutoFocus}>
        <DialogHeader class='min-w-0'>
          <DialogTitle>{t('content.dependencies.checkTitle')}</DialogTitle>
          <DialogDescription class='line-clamp-3 wrap-anywhere'>
            {t('content.dependencies.into', {
              name: cleanPluginText(props.name),
              instance: props.instanceName,
            })}
          </DialogDescription>
        </DialogHeader>
        <DialogScrollArea
          class='max-h-[50vh] px-2 text-sm'
          label={t('content.dependencies.checkTitle')}
        >
          <DependencyGroups
            class='gap-3'
            preview={props.preview}
            instanceId={props.instanceId}
            providerId={props.providerId}
          />
        </DialogScrollArea>
        <DialogFooter>
          <Button onClick={handleInstall}>
            <IconMdiDownload />
            {t('common.install')}
          </Button>
          <Button
            variant='secondary'
            onClick={() => others.onOpenChange?.(false)}
          >
            {t('common.cancel')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
