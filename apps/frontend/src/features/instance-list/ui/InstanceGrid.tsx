import type { Component } from 'solid-js';

import { For, Match, Show, Switch, untrack } from 'solid-js';

import {
  INSTANCE_LIST_CONTAINER_CLASS,
  type BrokenInstance,
  type Instance,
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
  view: InstanceView;
  shownIds: ReadonlySet<string>;
  isNothingFound: boolean;
  /** At least as high as what scrolls it. */
  keepsHeight?: boolean;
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
        'isolate grid flex-1 content-start',
        {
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
              class={cn({ 'pt-2': isRows() })}
            />
          ) : (
            <InstanceCardSlot
              instance={item() as Instance | BrokenInstance}
              view={props.view}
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
