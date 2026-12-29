import type { Component } from 'solid-js';

import { For, Match, Show, Switch, untrack } from 'solid-js';

import type {
  BrokenInstance,
  Instance,
  useBrokenInstances,
  useInstances,
} from '@/features/instance';

import { useTranslation } from '@/shared/i18n';
import {
  Button,
  EmptyState,
  LoadError,
  SkeletonList,
  useArrowNavigation,
} from '@/shared/ui-kit';
import { createDelayedFlag } from '@/shared/utils';

import { useCardFocus } from '../lib/useCardFocus';
import {
  getItemKey,
  isGroupHeader,
  type GridItem,
  type GroupHeader,
} from '../model/instanceOrder';
import { InstanceCardSlot } from './InstanceCardSlot';
import { InstanceGroupHeader } from './InstanceGroupHeader';

export type InstanceGridProps = {
  instances: ReturnType<typeof useInstances>;
  brokenInstances: ReturnType<typeof useBrokenInstances>;
  items: readonly GridItem[];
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
    () => props.items,
    () => props.getFocusFallback(),
  );

  // A cached or quick load would only flash the skeletons.
  const showSkeleton = createDelayedFlag(() => props.instances.isLoading());

  return (
    <div
      role='presentation'
      ref={[setRef, setGrid, (element) => props.gridRef(element)]}
      onKeyDown={onKeyDown}
      onFocusIn={handleFocusIn}
      onFocusOut={handleFocusOut}
      class='
        min-h-0 gap-4 grid flex-1 grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))]
        -mr-(--scrollbar-size) content-start overflow-y-auto
        scrollbar-gutter-stable
      '
    >
      <Switch>
        <Match when={props.instances.isLoading()}>
          <Show when={showSkeleton()}>
            <SkeletonList itemsCount={4} height={132} radius={6} />
          </Show>
        </Match>
        <Match when={props.instances.isFailed()}>
          <LoadError
            class='col-span-full m-auto'
            onRetry={props.instances.refetch}
          />
        </Match>
        {/* Only once both lists have answered: a failed one, or its retry, is not an empty one. */}
        <Match
          when={
            props.instances.data()?.length === 0 &&
            props.brokenInstances.data()?.length === 0
          }
        >
          <p class='text-muted-foreground col-span-full m-auto text-center whitespace-pre-line'>
            {t('home.noInstances')}
          </p>
        </Match>
      </Switch>
      {/* One list, whichever way the two queries went: a card that changes its group moves,
          and is not built again. */}
      <For each={props.items} keyed={getItemKey}>
        {(item) => {
          // A key never passes from a header to a card.
          const first = untrack(item);

          return isGroupHeader(first) ? (
            <InstanceGroupHeader
              header={item() as GroupHeader}
              shownIds={props.shownIds}
            />
          ) : (
            <InstanceCardSlot
              instance={item() as Instance | BrokenInstance}
              hidden={!props.shownIds.has(first.id)}
              holdMenu={props.holdMenu}
              holdDialog={props.holdDialog}
            />
          );
        }}
      </For>
      <Show when={props.brokenInstances.isFailed()}>
        <LoadError
          class='col-span-full'
          variant='inline'
          message={t('instance.broken.listError')}
          onRetry={props.brokenInstances.refetch}
        />
      </Show>
      <Show when={props.isNothingFound}>
        <EmptyState class='col-span-full' title={t('home.filters.nothing')}>
          <Button variant='link' onClick={() => props.onReset()}>
            {t('home.filters.resetAll')}
          </Button>
        </EmptyState>
      </Show>
    </div>
  );
};
