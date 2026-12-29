import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import {
  createEffect,
  createMemo,
  createSignal,
  For,
  Match,
  Show,
  Switch,
  omit,
  untrack,
} from 'solid-js';

import {
  useBrokenInstances,
  useInstances,
  useRunningInstancesContext,
} from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import {
  ARROW_NAV_ITEM_ATTRIBUTE,
  Button,
  EmptyState,
  LoadError,
  SkeletonList,
  useArrowNavigation,
} from '@/shared/ui-kit';
import { cn, createDelayedFlag } from '@/shared/utils';

import { useTypeToSearch } from '../lib/useTypeToSearch';
import {
  brokenTarget,
  instanceTarget,
  matchesFilters,
  NO_FILTERS,
  type FilterTarget,
} from '../model/instanceFilter';
import {
  createFiltersPreference,
  hasHiddenNewcomer,
  searchQuery,
  setSearchQuery,
} from '../model/instanceFilterStore';
import { BrokenInstanceCard } from './BrokenInstanceCard';
import { InstanceControlledCard } from './InstanceControlledCard';
import { InstanceFilters } from './InstanceFilters';

/** With this many or fewer all are in sight, and there is nothing to search among. */
const FEW_INSTANCES = 3;

const CARD_SELECTOR = `[${ARROW_NAV_ITEM_ATTRIBUTE}]`;

// By role too: a closed trigger of a menu is marked the same way.
const CLOSING_LAYER = ['menu', 'dialog', 'alertdialog']
  .map((role) => `[role="${role}"][data-closed]`)
  .join();

export type InstancesPanelProps = ComponentProps<'div'>;

export const InstancesPanel: Component<InstancesPanelProps> = (props) => {
  const others = omit(props, 'class');

  const [{ t }] = useTranslation();

  const instances = useInstances();
  const brokenInstances = useBrokenInstances();
  const [, { get }] = useRunningInstancesContext();

  const { setRef, onKeyDown } = useArrowNavigation();

  // A cached or quick load would only flash the skeletons.
  const showSkeleton = createDelayedFlag(instances.isLoading);

  const [filters, setFilters] = createFiltersPreference();

  const targets = createMemo((): FilterTarget[] => [
    ...(instances.data() ?? []).map((instance) =>
      instanceTarget(instance, get(instance.id)),
    ),
    ...(brokenInstances.data() ?? []).map(brokenTarget),
  ]);

  // Once is enough: a retry of a failed list loads again, and the bar is not to blink.
  const hasAnswered = createMemo<boolean>(
    (had) =>
      had === true || (!instances.isLoading() && !brokenInstances.isLoading()),
  );

  // Without the bar nothing is filtered: there would be no way to see what hides an instance.
  const hasBar = () => hasAnswered() && targets().length > FEW_INSTANCES;

  const appliedFilters = () => (hasBar() ? filters() : NO_FILTERS);
  const appliedQuery = () => (hasBar() ? searchQuery() : '');

  // A card stays while its menu or dialog is open: both are inside it. Apart, as the menu
  // closes after it has opened the dialog.
  const [menuId, setMenuId] = createSignal<string>();
  const [dialogId, setDialogId] = createSignal<string>();

  const hold = (setHeld: typeof setMenuId, id: string) => (isOpen: boolean) => {
    setHeld((held) => {
      if (isOpen) {
        return id;
      }

      return held === id ? undefined : held;
    });
  };

  const shownIds = createMemo(() => {
    const now = Date.now();

    return new Set(
      targets()
        .filter(
          (target) =>
            target.id === menuId() ||
            target.id === dialogId() ||
            matchesFilters(target, appliedFilters(), appliedQuery(), now),
        )
        .map(({ id }) => id),
    );
  });

  const shownInstances = createMemo(() =>
    instances.data()?.filter(({ id }) => shownIds().has(id)),
  );

  const shownBroken = createMemo(() =>
    brokenInstances.data()?.filter(({ id }) => shownIds().has(id)),
  );

  let search: HTMLInputElement | undefined;

  const reset = () => {
    setFilters(NO_FILTERS);
    setSearchQuery('');
  };

  // The button that resets goes away with what it reset.
  const resetAndFocus = () => {
    reset();
    search?.focus();
  };

  let root: HTMLDivElement | undefined;

  useTypeToSearch(
    () => root,
    () => (hasBar() ? search : undefined),
    setSearchQuery,
  );

  // A new instance that the search or the filters would hide clears them, so it is seen.
  createEffect(
    () => (instances.data() && brokenInstances.data() ? targets() : undefined),
    (current) => {
      // What hides is only looked at: a change of it is no newcomer.
      untrack(() => {
        if (
          current &&
          hasHiddenNewcomer(current, filters(), searchQuery(), Date.now())
        ) {
          reset();
        }
      });
    },
  );

  let grid: HTMLDivElement | undefined;
  let focusedCard: { element: Element; index: number } | undefined;

  const cards = () => [
    ...(grid?.querySelectorAll<HTMLElement>(CARD_SELECTOR) ?? []),
  ];

  // The card is the whole block: its play button has the focus of the card too.
  const handleFocusIn = (event: FocusEvent) => {
    const block = [...(grid?.children ?? [])].find((child) =>
      child.contains(event.target as Node),
    );

    // A menu or a dialog of a card is outside of the grid, and is still that card's.
    if (!block) {
      return;
    }

    const element = block.querySelector(CARD_SELECTOR);
    const index = cards().findIndex((card) => card === element);

    focusedCard = element && index >= 0 ? { element, index } : undefined;
  };

  // A card that leaves the list takes the focus with it: its neighbour gets it.
  const restoreFocus = () => {
    const active = document.activeElement;

    if (
      !focusedCard ||
      focusedCard.element.isConnected ||
      // A menu or a dialog on its way out still has it, and has nowhere to give it back to.
      (active !== document.body && !active?.closest(CLOSING_LAYER))
    ) {
      return;
    }

    const left = cards();
    const next = left[Math.min(focusedCard.index, left.length - 1)];

    focusedCard = undefined;
    (next ?? search)?.focus();
  };

  createEffect(
    () => shownIds(),
    () => {
      restoreFocus();

      // A closing layer gives the focus back a task later.
      const timer = setTimeout(restoreFocus);

      return () => clearTimeout(timer);
    },
  );

  return (
    <div
      ref={(element: HTMLDivElement) => (root = element)}
      class={cn('gap-4 min-h-0 flex flex-col', props.class)}
      {...others}
    >
      <Show when={hasBar()}>
        <InstanceFilters
          targets={targets()}
          filters={filters()}
          query={searchQuery()}
          onFiltersChange={setFilters}
          onQueryChange={setSearchQuery}
          onReset={resetAndFocus}
          inputRef={(element) => (search = element)}
        />
      </Show>
      {/* Always there, so that a change of its text is read out. */}
      <span role='status' class='sr-only'>
        {shownIds().size < targets().length
          ? t('home.filters.found', { count: shownIds().size })
          : undefined}
      </span>
      <div
        role='presentation'
        ref={[setRef, (element: HTMLDivElement) => (grid = element)]}
        onKeyDown={onKeyDown}
        onFocusIn={handleFocusIn}
        class='gap-4 min-h-0 flex flex-1 flex-wrap content-start overflow-y-auto'
      >
        <Switch>
          <Match when={instances.isLoading()}>
            <Show when={showSkeleton()}>
              <SkeletonList
                itemsCount={4}
                width={132}
                height={132}
                radius={6}
              />
            </Show>
          </Match>
          <Match when={instances.isFailed()}>
            <LoadError class='m-auto' onRetry={instances.refetch} />
          </Match>
          {/* Only once both lists have answered: a failed one, or its retry, is not an empty one. */}
          <Match
            when={
              instances.data()?.length === 0 &&
              brokenInstances.data()?.length === 0
            }
          >
            <p class='text-muted-foreground m-auto text-center whitespace-pre-line'>
              {t('home.noInstances')}
            </p>
          </Match>
          <Match when={shownInstances()}>
            <For each={shownInstances()}>
              {(instance) => (
                <InstanceControlledCard
                  instance={instance}
                  onMenuOpenChange={hold(setMenuId, instance.id)}
                  onDialogOpenChange={hold(setDialogId, instance.id)}
                />
              )}
            </For>
          </Match>
        </Switch>
        {/* Shown whichever way the list of the readable ones went, so an instance that cannot
            be read is not missing just because another one failed to load. */}
        <For each={shownBroken()}>
          {(instance) => (
            <BrokenInstanceCard
              instance={instance}
              onMenuOpenChange={hold(setMenuId, instance.id)}
              onDialogOpenChange={hold(setDialogId, instance.id)}
            />
          )}
        </For>
        <Show when={brokenInstances.isFailed()}>
          <LoadError
            class='w-full self-start'
            variant='inline'
            message={t('instance.broken.listError')}
            onRetry={brokenInstances.refetch}
          />
        </Show>
        <Show when={hasBar() && shownIds().size === 0}>
          <EmptyState title={t('home.filters.nothing')}>
            <Button variant='link' onClick={resetAndFocus}>
              {t('home.filters.resetAll')}
            </Button>
          </EmptyState>
        </Show>
      </div>
    </div>
  );
};
