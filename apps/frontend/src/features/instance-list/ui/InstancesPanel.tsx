import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { omit, Show } from 'solid-js';

import { useBrokenInstances, useInstances } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { cn } from '@/shared/utils';

import { useCardFlip } from '../lib/useCardFlip';
import { useHeroBlock } from '../lib/useHeroBlock';
import { useInstanceArrangement } from '../lib/useInstanceArrangement';
import {
  FEW_INSTANCES,
  useInstanceFiltering,
} from '../lib/useInstanceFiltering';
import { useStickyClip } from '../lib/useStickyClip';
import { useTypeToSearch } from '../lib/useTypeToSearch';
import { searchQuery, setSearchQuery } from '../model/instanceFilterStore';
import { InstanceArrangementMenu } from './InstanceArrangementMenu';
import { InstanceFilters } from './InstanceFilters';
import { InstanceGrid } from './InstanceGrid';
import { InstanceHero } from './InstanceHero';

export type InstancesPanelProps = ComponentProps<'div'>;

export const InstancesPanel: Component<InstancesPanelProps> = (props) => {
  const others = omit(props, 'class');

  const [{ t }] = useTranslation();

  const instances = useInstances();
  const brokenInstances = useBrokenInstances();
  const filtering = useInstanceFiltering(instances, brokenInstances);

  let root: HTMLDivElement | undefined;
  let search: HTMLInputElement | undefined;
  let grid: HTMLDivElement | undefined;

  const flip = useCardFlip(
    () => grid,
    () => root,
  );
  let bar: HTMLDivElement | undefined;
  useStickyClip(
    () => root,
    () => bar,
    () => grid,
  );

  const { arrangement, setArrangement, view, items, stampOf } =
    useInstanceArrangement(
      instances,
      brokenInstances,
      () => filtering.targets().length > FEW_INSTANCES,
    );

  const block = useHeroBlock(instances, filtering, arrangement, stampOf);
  let heroElement: HTMLElement | undefined;

  // A change of what is searched for is seen from its first result: the block above is left.
  const search_ = (change: () => void) => {
    flip(change);

    const height = heroElement?.offsetHeight ?? 0;

    if (root && root.scrollTop > height) {
      root.scrollTop = height;
    }
  };

  const changeQuery = (query: string) => search_(() => setSearchQuery(query));

  // The button that resets goes away with what it reset.
  const resetAndFocus = () => {
    flip(filtering.reset);
    search?.focus();
  };

  useTypeToSearch(
    () => root,
    () => (filtering.hasBar() ? search : undefined),
    changeQuery,
  );

  return (
    <div
      ref={(element: HTMLDivElement) => (root = element)}
      // The one that scrolls. The pixels at the top and the left are for the rings of the focus.
      class={cn(
        `
          min-h-0 -mt-0.5 -ml-0.5 pt-0.5 pl-0.5 -mr-(--scrollbar-size) flex
          flex-col overflow-y-auto scrollbar-gutter-stable
        `,
        props.class,
      )}
      {...others}
    >
      <Show when={block.hero()}>
        {(instance) => (
          <InstanceHero
            ref={(element) => (heroElement = element)}
            instance={instance()}
            onMenuOpenChange={block.holdMenu(instance().id)}
            onDialogOpenChange={block.holdDialog(instance().id)}
          />
        )}
      </Show>
      {/* Always there, so that the cut under it is counted from the start. */}
      <div
        ref={(element: HTMLDivElement) => (bar = element)}
        class={cn('top-0 sticky z-10', { 'pb-4': filtering.hasBar() })}
      >
        <Show when={filtering.hasBar()}>
          <InstanceFilters
            targets={filtering.targets()}
            filters={filtering.filters()}
            query={searchQuery()}
            onFiltersChange={(filters) =>
              search_(() => filtering.setFilters(filters))
            }
            onQueryChange={changeQuery}
            onReset={resetAndFocus}
            inputRef={(element) => (search = element)}
          >
            <InstanceArrangementMenu
              arrangement={arrangement()}
              onChange={(next) => flip(() => setArrangement(next))}
            />
          </InstanceFilters>
        </Show>
      </div>
      {/* Always there, so that a change of its text is read out. */}
      <span role='status' class='sr-only'>
        {filtering.shownIds().size < filtering.targets().length
          ? t('home.filters.found', { count: filtering.shownIds().size })
          : undefined}
      </span>
      <InstanceGrid
        gridRef={(element) => (grid = element)}
        instances={instances}
        brokenInstances={brokenInstances}
        items={items()}
        view={view()}
        shownIds={block.listedIds()}
        // Room to stay scrolled where it is, however few are found.
        keepsHeight={!!block.hero() && block.isSearching()}
        // Only when both lists have answered: a failed one shows its error instead.
        isNothingFound={
          filtering.hasBar() &&
          !!instances.data() &&
          !!brokenInstances.data() &&
          filtering.shownIds().size === 0
        }
        onReset={resetAndFocus}
        holdMenu={filtering.holdMenu}
        holdDialog={filtering.holdDialog}
        getFocusFallback={() => search}
      />
    </div>
  );
};
