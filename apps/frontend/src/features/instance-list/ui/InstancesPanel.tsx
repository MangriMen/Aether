import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { omit, Show } from 'solid-js';

import { useBrokenInstances, useInstances } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { cn } from '@/shared/utils';

import { useCardFlip } from '../lib/useCardFlip';
import { useInstanceArrangement } from '../lib/useInstanceArrangement';
import {
  FEW_INSTANCES,
  useInstanceFiltering,
} from '../lib/useInstanceFiltering';
import { useTypeToSearch } from '../lib/useTypeToSearch';
import { searchQuery, setSearchQuery } from '../model/instanceFilterStore';
import { InstanceArrangementMenu } from './InstanceArrangementMenu';
import { InstanceFilters } from './InstanceFilters';
import { InstanceGrid } from './InstanceGrid';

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

  const flip = useCardFlip(() => grid);

  const { arrangement, setArrangement, view, items } = useInstanceArrangement(
    instances,
    brokenInstances,
    () => filtering.targets().length > FEW_INSTANCES,
  );

  const changeQuery = (query: string) => flip(() => setSearchQuery(query));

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
      class={cn('gap-4 min-h-0 flex flex-col', props.class)}
      {...others}
    >
      <Show when={filtering.hasBar()}>
        <InstanceFilters
          targets={filtering.targets()}
          filters={filtering.filters()}
          query={searchQuery()}
          onFiltersChange={(filters) =>
            flip(() => filtering.setFilters(filters))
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
        shownIds={filtering.shownIds()}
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
