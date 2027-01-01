import type { Component } from 'solid-js';

import { createMemo, For, Match, Show, Switch, untrack } from 'solid-js';

import {
  INSTANCE_LIST_CONTAINER_CLASS,
  type InstanceView,
  type useBrokenInstances,
  type useInstances,
} from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import {
  Button,
  EmptyState,
  LoadError,
  SkeletonList,
  useArrowNavigation,
} from '@/shared/ui-kit';
import { cn, createDelayedFlag } from '@/shared/utils';

import { useCardFocus } from '../lib/useCardFocus';
import {
  getItemKey,
  getShownKeys,
  isGroupHeader,
  type GridCard,
  type GridItem,
  type GroupHeader,
} from '../model/instanceOrder';
import { InstanceAddTiles } from './InstanceAddTiles';
import { InstanceCardSlot } from './InstanceCardSlot';
import { InstanceGroupHeader } from './InstanceGroupHeader';
import { InstancesEmpty } from './InstancesEmpty';

export type InstanceGridProps = {
  instances: ReturnType<typeof useInstances>;
  brokenInstances: ReturnType<typeof useBrokenInstances>;
  items: readonly GridItem[];
  view: InstanceView;
  shownIds: ReadonlySet<string>;
  isNothingFound: boolean;
  /** At least as high as what scrolls it. */
  keepsHeight?: boolean;
  /** Both lists have answered with nothing: a failed one, or its retry, is not an empty one. */
  isEmpty: boolean;
  /** So few that the ways to one more stand after them. */
  isFew: boolean;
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

  // By the card and not by the instance: one of several cards of an instance may go alone.
  const shownKeys = createMemo(() => getShownKeys(props.items, props.shownIds));

  const { setRef, onKeyDown } = useArrowNavigation();
  const { setGrid, handleFocusIn, handleFocusOut } = useCardFocus(
    shownKeys,
    () => props.items,
    () => props.getFocusFallback(),
  );

  const isRows = () => props.view === 'rows';

  // A cached or quick load would only flash the skeletons.
  const showSkeleton = createDelayedFlag(() => props.instances.isLoading());

  return (
    <div
      role='presentation'
      ref={[setRef, setGrid, (element) => props.gridRef(element)]}
      onKeyDown={onKeyDown}
      onFocusIn={handleFocusIn}
      onFocusOut={handleFocusOut}
      class={cn(
        // Isolated: the buttons of the cards are not to come over the sticky bar.
        // The margin keeps what gets the focus out from under the sticky bar (`useStickyClip`).
        'isolate grid **:focus:scroll-mt-(--sticky-bar-height)',
        {
          // Of a few, the block above takes the room that is left.
          'flex-1': !props.isFew,
          'shrink-0': props.isFew,
          'content-start': !props.isEmpty,
          // In the middle of the page: there is nothing else on it.
          'content-center': props.isEmpty,
          // Still as tall as the cards: the cut is counted from the box of the grid.
          'min-h-full shrink-0 basis-auto': props.keepsHeight,
          'gap-4 grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))]': !isRows(),
          'gap-1 grid-cols-1': isRows(),
          [INSTANCE_LIST_CONTAINER_CLASS]: isRows(),
        },
      )}
    >
      <Switch>
        <Match when={props.instances.isLoading()}>
          <Show when={showSkeleton()}>
            <SkeletonList
              itemsCount={4}
              height={isRows() ? 48 : 132}
              radius={6}
            />
          </Show>
        </Match>
        <Match when={props.instances.isFailed()}>
          <LoadError
            class='col-span-full m-auto'
            onRetry={props.instances.refetch}
          />
        </Match>
        <Match when={props.isEmpty}>
          <InstancesEmpty />
        </Match>
      </Switch>
      {/* One list, whichever way the two queries went: a card that changes its group moves,
          and is not built again. */}
      <For each={props.items} keyed={getItemKey}>
        {(item) => {
          // A key never passes from a header to a card.
          const first = untrack(item);

          if (isGroupHeader(first)) {
            return (
              <InstanceGroupHeader
                header={item() as GroupHeader}
                shownIds={props.shownIds}
                class={cn({ 'pt-2': isRows() })}
              />
            );
          }

          // The wrapper is new with every count of the list, the instance in it is not.
          const instance = createMemo(() => (item() as GridCard).instance);

          return (
            <InstanceCardSlot
              instance={instance()}
              view={props.view}
              hidden={!shownKeys().has(first.key)}
              holdMenu={props.holdMenu}
              holdDialog={props.holdDialog}
            />
          );
        }}
      </For>
      {/* Right in the grid and marked like a card: the focus of a card that goes may come to
          them, and theirs to a card. */}
      <Show when={props.isFew}>
        <InstanceAddTiles />
      </Show>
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
