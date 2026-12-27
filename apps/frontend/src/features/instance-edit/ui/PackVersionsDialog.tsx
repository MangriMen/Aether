import type { DialogRootProps } from '@kobalte/core/dialog';

import { For, omit, Show, type Component } from 'solid-js';

import type { Instance } from '@/features/instance';

import {
  ContentVersionTypeBadge,
  instanceToContentGetParams,
  useContentVersions,
  type ContentVersion,
} from '@/features/content';
import { MOD_LOADER_NAMES } from '@/features/minecraft';
import { formatRelativeTime, formatTime } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  LoadError,
  Skeleton,
} from '@/shared/ui-kit';

export type PackVersionsDialogProps = DialogRootProps & {
  instance: Instance;
  installedId: ContentVersion['id'];
  /** Nothing can be installed now. */
  blocked: boolean;
  onChoose: (version: ContentVersion) => void;
};

/** The versions of the instance's pack, to install any of them. */
export const PackVersionsDialog: Component<PackVersionsDialogProps> = (
  props,
) => {
  const others = omit(props, 'instance', 'installedId', 'blocked', 'onChoose');

  const [{ t, locale }] = useTranslation();

  const versions = useContentVersions(() =>
    instanceToContentGetParams(props.instance),
  );

  const describeGame = (version: ContentVersion) =>
    [
      version.gameVersions.join(', '),
      version.loaders.map((loader) => MOD_LOADER_NAMES[loader]).join(', '),
    ]
      .filter(Boolean)
      .join(' · ');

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
            <ul class='max-h-96 overflow-y-auto'>
              <For
                each={list()}
                keyed={(version) => version.id}
                fallback={
                  <li class='text-sm text-muted-foreground'>
                    {t('instance.instanceSettings.versionsEmpty')}
                  </li>
                }
              >
                {(version) => {
                  const isInstalled = () => version().id === props.installedId;
                  const action = () =>
                    isInstalled()
                      ? t('instance.instanceSettings.reinstall')
                      : t('common.install');

                  return (
                    <li
                      class='gap-3 py-1.5 pr-1 flex items-center'
                      aria-current={isInstalled() ? 'true' : undefined}
                    >
                      <ContentVersionTypeBadge
                        class='shrink-0'
                        type={version().versionType}
                        title={t(
                          `contentVersion.channels.${version().versionType}`,
                        )}
                      />
                      <div class='min-w-0 text-sm flex grow flex-col'>
                        <span class='font-medium wrap-anywhere'>
                          {version().versionNumber}
                          <Show when={isInstalled()}>
                            <span class='font-normal text-muted-foreground'>
                              {' · '}
                              {t('instance.instanceSettings.versionInstalled')}
                            </span>
                          </Show>
                        </span>
                        <span class='text-muted-foreground'>
                          {describeGame(version())}
                        </span>
                        <span
                          class='text-xs text-muted-foreground'
                          title={formatTime(version().datePublished, locale())}
                        >
                          {formatRelativeTime(
                            version().datePublished,
                            locale(),
                          )}
                        </span>
                      </div>
                      <Button
                        class='shrink-0'
                        size='sm'
                        variant='secondary'
                        aria-label={`${action()}: ${version().versionNumber}`}
                        disabled={props.blocked}
                        onClick={() => props.onChoose(version())}
                      >
                        {action()}
                      </Button>
                    </li>
                  );
                }}
              </For>
            </ul>
          )}
        </Show>
      </DialogContent>
    </Dialog>
  );
};
