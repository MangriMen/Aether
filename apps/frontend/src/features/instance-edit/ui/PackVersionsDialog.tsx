import type { DialogRootProps } from '@kobalte/core/dialog';

import { omit, Show, type Component } from 'solid-js';

import type { Instance } from '@/features/instance';

import {
  instanceToContentGetParams,
  useContentVersions,
} from '@/features/content';
import { useTranslation } from '@/shared/i18n';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  LoadError,
  Skeleton,
} from '@/shared/ui-kit';

import { PackVersionList, type PackVersionListProps } from './PackVersionList';

export type PackVersionsDialogProps = DialogRootProps &
  Omit<PackVersionListProps, 'versions'> & { instance: Instance };

/** The versions of the instance's pack, to install any of them. */
export const PackVersionsDialog: Component<PackVersionsDialogProps> = (
  props,
) => {
  const others = omit(props, 'instance', 'installedId', 'blocked', 'onChoose');

  const [{ t }] = useTranslation();

  const versions = useContentVersions(() =>
    instanceToContentGetParams(props.instance),
  );

  return (
    <Dialog {...others}>
      <DialogContent class='max-w-xl'>
        <DialogHeader>
          <DialogTitle>
            {t('instance.instanceSettings.versionsTitle')}
          </DialogTitle>
          <DialogDescription>
            {t('instance.instanceSettings.versionsDescription')}
          </DialogDescription>
        </DialogHeader>
        <Show
          when={versions.data()}
          fallback={
            <Show
              when={versions.isFailed()}
              fallback={<Skeleton class='rounded-md' height={48} />}
            >
              <LoadError
                variant='inline'
                message={t('instance.instanceSettings.versionsLoadError')}
                onRetry={versions.refetch}
              />
            </Show>
          }
        >
          {(list) => (
            <PackVersionList
              versions={list()}
              installedId={props.installedId}
              blocked={props.blocked}
              onChoose={props.onChoose}
            />
          )}
        </Show>
      </DialogContent>
    </Dialog>
  );
};
