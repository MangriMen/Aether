import type { Component } from 'solid-js';

import { For, Match, Show, Switch } from 'solid-js';

import type { useBrokenInstances, useInstances } from '@/features/instance';

import { useTranslation } from '@/shared/i18n';
import {
  Button,
  EmptyState,
  LoadError,
  SkeletonList,
  useArrowNavigation,
} from '@/shared/ui-kit';
import { createDelayedFlag } from '@/shared/utils';

import { CARD_SLOT_ATTRIBUTE } from '../lib/useCardFlip';
import { useCardFocus } from '../lib/useCardFocus';
import { BrokenInstanceCard } from './BrokenInstanceCard';
import { InstanceControlledCard } from './InstanceControlledCard';

export type InstanceGridProps = {
  instances: ReturnType<typeof useInstances>;
  brokenInstances: ReturnType<typeof useBrokenInstances>;
  shownIds: ReadonlySet<string>;
  isNothingFound: boolean;
  onReset: () => void;
  holdMenu: (id: string) => (isOpen: boolean) => void;
  holdDialog: (id: string) => (isOpen: boolean) => void;
  /** Where the focus goes when no card is left. */
  getFocusFallback: () => HTMLElement | undefined;
  gridRef: (element: HTMLDivElement) => void;
};

/** The cards of the instances, and what stands in their place. */
export const InstanceGrid: Component<InstanceGridProps> = (props) => {
  const [{ t }] = useTranslation();

  const { setRef, onKeyDown } = useArrowNavigation();
  const { setGrid, handleFocusIn, handleFocusOut } = useCardFocus(
    () => props.shownIds,
    () => props.getFocusFallback(),
  );

  // A cached or quick load would only flash the skeletons.
  const showSkeleton = createDelayedFlag(() => props.instances.isLoading());

  // A filtered out card is hidden, not removed: to build the cards again takes long enough
  // to be seen.
  const slot = (id: string) => ({
    [CARD_SLOT_ATTRIBUTE]: '',
    hidden: !props.shownIds.has(id),
  });

  return (
    <div
      role='presentation'
      ref={[setRef, setGrid, (element) => props.gridRef(element)]}
      onKeyDown={onKeyDown}
      onFocusIn={handleFocusIn}
      onFocusOut={handleFocusOut}
      class='gap-4 min-h-0 flex flex-1 flex-wrap content-start overflow-y-auto'
    >
      <Switch>
        <Match when={props.instances.isLoading()}>
          <Show when={showSkeleton()}>
            <SkeletonList itemsCount={4} width={132} height={132} radius={6} />
          </Show>
        </Match>
        <Match when={props.instances.isFailed()}>
          <LoadError class='m-auto' onRetry={props.instances.refetch} />
        </Match>
        {/* Only once both lists have answered: a failed one, or its retry, is not an empty one. */}
        <Match
          when={
            props.instances.data()?.length === 0 &&
            props.brokenInstances.data()?.length === 0
          }
        >
          <p class='text-muted-foreground m-auto text-center whitespace-pre-line'>
            {t('home.noInstances')}
          </p>
        </Match>
        <Match when={props.instances.data()}>
          <For each={props.instances.data()}>
            {(instance) => (
              <div {...slot(instance.id)}>
                <InstanceControlledCard
                  instance={instance}
                  onMenuOpenChange={props.holdMenu(instance.id)}
                  onDialogOpenChange={props.holdDialog(instance.id)}
                />
              </div>
            )}
          </For>
        </Match>
      </Switch>
      {/* Shown whichever way the list of the readable ones went, so an instance that cannot
          be read is not missing just because another one failed to load. */}
      <For each={props.brokenInstances.data()}>
        {(instance) => (
          <div {...slot(instance.id)}>
            <BrokenInstanceCard
              instance={instance}
              onMenuOpenChange={props.holdMenu(instance.id)}
              onDialogOpenChange={props.holdDialog(instance.id)}
            />
          </div>
        )}
      </For>
      <Show when={props.brokenInstances.isFailed()}>
        <LoadError
          class='w-full self-start'
          variant='inline'
          message={t('instance.broken.listError')}
          onRetry={props.brokenInstances.refetch}
        />
      </Show>
      <Show when={props.isNothingFound}>
        <EmptyState title={t('home.filters.nothing')}>
          <Button variant='link' onClick={() => props.onReset()}>
            {t('home.filters.resetAll')}
          </Button>
        </EmptyState>
      </Show>
    </div>
  );
};
