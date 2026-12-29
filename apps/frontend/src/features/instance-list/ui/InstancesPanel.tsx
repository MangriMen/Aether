import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import {
  createEffect,
  createMemo,
  createSignal,
  For,
  Match,
  onSettled,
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
  Button,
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

const CARD_SELECTOR = '[data-arrow-nav-item]';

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

  const hasAnswered = () =>
    !instances.isLoading() && !brokenInstances.isLoading();

  // Without the bar nothing is filtered: there would be no way to see what hides an instance.
  const hasBar = () => hasAnswered() && targets().length > FEW_INSTANCES;

  const appliedFilters = () => (hasBar() ? filters() : NO_FILTERS);
  const appliedQuery = () => (hasBar() ? searchQuery() : '');

  // A card with a dialog of its own stays while the dialog is open: the dialog is inside it.
  const [heldId, setHeldId] = createSignal<string>();

  const holdCard = (id: string) => (isOpen: boolean) => {
    setHeldId(isOpen ? id : undefined);
  };

  const isShown = (target: FilterTarget) =>
    target.id === heldId() ||
    matchesFilters(target, appliedFilters(), appliedQuery(), Date.now());

  const shownInstances = createMemo(() =>
    instances
      .data()
      ?.filter((instance) =>
        isShown(instanceTarget(instance, get(instance.id))),
      ),
  );

  const shownBroken = createMemo(() =>
    brokenInstances
      .data()
      ?.filter((instance) => isShown(brokenTarget(instance))),
  );

  const shownCount = () =>
    (shownInstances()?.length ?? 0) + (shownBroken()?.length ?? 0);

  const isNarrowed = () =>
    hasBar() &&
    (appliedQuery().trim() !== '' || appliedFilters() !== NO_FILTERS) &&
    shownCount() < targets().length;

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

  useTypeToSearch(() => (hasBar() ? search : undefined), setSearchQuery);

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

  const handleFocusIn = (event: FocusEvent) => {
    const element = event.target as Element;
    const index = [...(grid?.querySelectorAll(CARD_SELECTOR) ?? [])].indexOf(
      element,
    );

    focusedCard = index < 0 ? undefined : { element, index };
  };

  // A card that leaves the list takes the focus with it: its neighbour gets it.
  createEffect(
    () => shownCount(),
    () => {
      if (
        !focusedCard ||
        focusedCard.element.isConnected ||
        document.activeElement !== document.body
      ) {
        return;
      }

      const cards = [
        ...(grid?.querySelectorAll<HTMLElement>(CARD_SELECTOR) ?? []),
      ];
      const next = cards[Math.min(focusedCard.index, cards.length - 1)];

      (next ?? search)?.focus();
    },
  );

  onSettled(() => () => {
    focusedCard = undefined;
  });

  return (
    <div class={cn('gap-4 min-h-0 flex flex-col', props.class)} {...others}>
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
        {isNarrowed()
          ? t('home.filters.found', { count: shownCount() })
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
                  onDialogOpenChange={holdCard(instance.id)}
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
              onDialogOpenChange={holdCard(instance.id)}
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
        <Show when={hasBar() && shownCount() === 0}>
          <div class='text-muted-foreground m-auto text-center'>
            <p>{t('home.filters.nothing')}</p>
            <Button variant='link' onClick={resetAndFocus}>
              {t('home.filters.resetAll')}
            </Button>
          </div>
        </Show>
      </div>
    </div>
  );
};
