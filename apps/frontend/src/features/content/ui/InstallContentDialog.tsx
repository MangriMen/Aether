import type { DialogRootProps } from '@kobalte/core/dialog';

import IconMdiMagnify from '~icons/mdi/magnify';
import {
  createMemo,
  createSignal,
  For,
  Match,
  Show,
  Switch,
  type Component,
  omit,
} from 'solid-js';

import type { PartialBy } from '@/shared/utils';

import { useInstances } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import {
  CombinedTextField,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  LoadError,
  SkeletonList,
} from '@/shared/ui-kit';
import { createDelayedFlag } from '@/shared/utils';

import type { ContentCompatibilityCheckParams } from '../model/compatibility';
import type { ContentItem } from '../model/contentItem';
import type { ContentManager } from '../model/contentManager';

import { useCheckCompatibility } from '../api/contentQueries';
import { InstallContentDialogListItem } from './InstallContentDialogListItem';

export type InstallContentDialogProps = DialogRootProps & {
  item: ContentItem;
  manager: ContentManager;
};

export const InstallContentDialog: Component<InstallContentDialogProps> = (
  props,
) => {
  const others = omit(props, 'item', 'manager');

  const [{ t }] = useTranslation();
  const instances = useInstances();
  const showSkeleton = createDelayedFlag(instances.isLoading);

  const instanceIds = createMemo(
    () => instances.data()?.map((instance) => instance.id) ?? [],
  );

  const contentCheckParams = (): PartialBy<
    ContentCompatibilityCheckParams,
    'providerId'
  > => ({
    providerId: props.manager.providerId(),
    contentItem: props.item,
  });

  const checkCompatibility = useCheckCompatibility(
    () => instanceIds(),
    () => contentCheckParams(),
  );

  const [searchQuery, setSearchQuery] = createSignal('');

  const filteredInstances = createMemo(() =>
    instances
      .data()
      ?.filter((instance) =>
        instance.name.toLowerCase().includes(searchQuery().toLowerCase()),
      ),
  );

  return (
    <Dialog {...others}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('instance.installContent')}</DialogTitle>
        </DialogHeader>
        <Show
          when={!checkCompatibility.isError}
          fallback={
            <div>{t('instance.unableToGetCompatibilityStatistics')}</div>
          }
        >
          <CombinedTextField
            value={searchQuery()}
            onChange={setSearchQuery}
            inputProps={{
              class: 'pl-10',
              placeholder: t('instance.searchInstance'),
              type: 'text',
            }}
            leadingIcons={
              <div class='px-2.5 my-px flex h-full items-center'>
                <IconMdiMagnify />
              </div>
            }
          />
          <div class='gap-2 flex flex-col'>
            <Switch>
              <Match when={instances.isLoading()}>
                <Show when={showSkeleton()}>
                  <SkeletonList itemsCount={3} height={60} radius={6} />
                </Show>
              </Match>
              <Match when={instances.error() !== null && !instances.data()}>
                <LoadError
                  variant='inline'
                  message={t('common.loadFailed')}
                  retryLabel={t('common.retry')}
                  onRetry={() => void instances.query.refetch()}
                />
              </Match>
              <Match when={(filteredInstances()?.length ?? 0) > 0}>
                <For each={filteredInstances()}>
                  {(instance) => (
                    <InstallContentDialogListItem
                      item={props.item}
                      instance={instance}
                      manager={props.manager}
                      checkCompatibilityData={checkCompatibility.data}
                      // The answer of the previous instances or params is only a placeholder.
                      isLoadingCheckCompatibilityData={
                        checkCompatibility.isLoading ||
                        checkCompatibility.isPlaceholderData
                      }
                      onCloseDialog={() => others.onOpenChange?.(false)}
                    />
                  )}
                </For>
              </Match>
              <Match when={filteredInstances()}>
                <span class='text-muted-foreground self-center'>
                  {t('content.noMatchingInstances')}
                </span>
              </Match>
            </Switch>
          </div>
        </Show>
      </DialogContent>
    </Dialog>
  );
};
