import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { flush, omit, Show } from 'solid-js';

import {
  useBrokenInstances,
  useInstances,
  usePinnedInstanceId,
} from '@/features/instance';
import {
  showInstanceGroupDialog,
  useInstanceGroups,
} from '@/features/instance-groups';
import { useTranslation } from '@/shared/i18n';
import { cn } from '@/shared/utils';

import { useCardFlip } from '../lib/useCardFlip';
import { useCollapsedGroups } from '../lib/useCollapsedGroups';
import { useHeroBlock } from '../lib/useHeroBlock';
import { useInstanceArrangement } from '../lib/useInstanceArrangement';
import { useInstanceFiltering } from '../lib/useInstanceFiltering';
import { useSelectionPanel } from '../lib/useSelectionPanel';
import { useStickyClip } from '../lib/useStickyClip';
import { useTypeToSearch } from '../lib/useTypeToSearch';
import { searchQuery, setSearchQuery } from '../model/instanceFilterStore';
import { isFewCount } from '../model/listMode';
import { InstanceSelectionContext } from '../model/selectionContext';
import { InstanceArrangementMenu } from './InstanceArrangementMenu';
import { InstanceFilters } from './InstanceFilters';
import { InstanceGrid } from './InstanceGrid';
import { InstanceHero } from './InstanceHero';
import { RemovalProgressBar } from './RemovalProgressBar';
import { RemoveSelectedDialog } from './RemoveSelectedDialog';
import { SelectionBar } from './SelectionBar';

export type InstancesPanelProps = Omit<ComponentProps<'div'>, 'ref'> & {
  /** Gets the element that scrolls. */
  scrollerRef?: (element: HTMLDivElement) => void;
};

export const InstancesPanel: Component<InstancesPanelProps> = (props) => {
  const others = omit(props, 'class', 'scrollerRef');

  const [{ t }] = useTranslation();

  const instances = useInstances();
  const brokenInstances = useBrokenInstances();
  const filtering = useInstanceFiltering(instances, brokenInstances);
  const pinned = usePinnedInstanceId();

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

  const isFew = () => filtering.mode() === 'few';

  const groups = useInstanceGroups();

  const {
    applied,
    changeArrangement,
    view,
    items,
    stampOf,
    isGrouping,
    isGroupingFailed,
  } = useInstanceArrangement(
    instances,
    brokenInstances,
    // By the count alone: the cards are drawn before both lists have answered, and a few are
    // not to be grouped or in rows until then.
    () => isFewCount(filtering.targets().length),
    pinned.data,
    groups,
    () => filtering.mode() === 'many' && !!instances.data(),
    filtering.isSearching,
  );

  const block = useHeroBlock(instances, filtering, applied, stampOf, pinned);

  const collapse = useCollapsedGroups(
    items,
    filtering.isSearching,
    filtering.newcomerIds,
  );

  // A change of what is searched for is seen from its first result: the block above is left.
  // Scrolled within the change, so the cards move from where they were seen.
  const changeFound = (change: () => void) => {
    flip(() => {
      change();
      flush();
      block.scrollBackTo(root);
    });
  };

  /** After "New group…": the new one is to be seen. */
  const showMyGroups = () =>
    flip(() => changeArrangement({ grouping: 'custom' }));

  const changeQuery = (query: string) =>
    changeFound(() => setSearchQuery(query));

  // The button that resets goes away with what it reset.
  const resetAndFocus = () => {
    flip(filtering.reset);
    search?.focus();
  };

  const {
    selection,
    removal,
    summary,
    leave,
    finish: finishSelection,
    takeEscape,
    setBar,
  } = useSelectionPanel({
    page: () => root,
    search: () => search,
    isEnabled: () => filtering.mode() === 'many',
    instances: () => {
      const read = instances.data();
      const damaged = brokenInstances.data();

      return read && damaged ? [...read, ...damaged] : undefined;
    },
    hero: block.hero,
    foundIds: filtering.shownIds,
    items,
    listedIds: block.listedIds,
    collapsedKeys: collapse.collapsedKeys,
    pinnedId: pinned.data,
  });

  const showNewGroupOfSelected = () => {
    showMyGroups();
    // The focus goes to where the card stands now.
    flush();
    finishSelection();
  };

  useTypeToSearch(
    () => root,
    () => (filtering.hasBar() ? search : undefined),
    changeQuery,
    takeEscape,
  );

  return (
    <InstanceSelectionContext value={selection}>
      <div
        ref={(element: HTMLDivElement) => {
          root = element;
          props.scrollerRef?.(element);
        }}
        // The one that scrolls.
        class={cn(
          `
          min-h-0 -mr-(--scrollbar-size) flex flex-col overflow-y-auto
          scrollbar-gutter-stable
        `,
          props.class,
        )}
        {...others}
      >
        <Show when={block.hero()}>
          {(instance) => (
            <InstanceHero
              ref={block.setElement}
              isLarge={isFew()}
              // By its id: another one may be held in the block by its menu.
              isPinned={instance().id === pinned.data()}
              instance={instance()}
              onMenuOpenChange={block.holdMenu(instance().id)}
              onDialogOpenChange={block.holdDialog(instance().id)}
              onNewGroupSaved={showMyGroups}
            />
          )}
        </Show>
        {/* Always there, so that the cut under it is counted from the start. */}
        <div
          ref={(element: HTMLDivElement) => (bar = element)}
          data-flight-cover=''
          class={cn('top-0 sticky z-10', { 'pb-4': filtering.hasBar() })}
        >
          <Show when={filtering.hasBar()}>
            <InstanceFilters
              targets={filtering.targets()}
              filters={filtering.filters()}
              query={searchQuery()}
              onFiltersChange={(filters) =>
                changeFound(() => filtering.setFilters(filters))
              }
              onQueryChange={changeQuery}
              onReset={resetAndFocus}
              inputRef={(element) => (search = element)}
            >
              <InstanceArrangementMenu
                arrangement={applied()}
                onChange={(change) => flip(() => changeArrangement(change))}
                hasGroups={!!groups.data()?.length}
                onNewGroup={() =>
                  showInstanceGroupDialog({ onSaved: showMyGroups })
                }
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
          collapsedKeys={collapse.collapsedKeys()}
          isSearching={filtering.isSearching()}
          onToggleGroup={(groupKey) => flip(() => collapse.toggle(groupKey))}
          // Room to stay scrolled where it is, however few are found.
          keepsHeight={!!block.hero() && filtering.isSearching()}
          isEmpty={filtering.mode() === 'empty'}
          isFew={isFew()}
          // Only when both lists have answered: a failed one shows its error instead.
          isNothingFound={
            filtering.hasBar() &&
            filtering.isComplete() &&
            filtering.shownIds().size === 0
          }
          onReset={resetAndFocus}
          holdMenu={filtering.holdMenu}
          holdDialog={filtering.holdDialog}
          onNewGroupSaved={showMyGroups}
          getFocusFallback={() => search}
          isGrouping={isGrouping()}
          onRetryGroups={isGroupingFailed() ? groups.refetch : undefined}
          hasBottomBar={selection.isMode() || !!removal.progress()}
        />
        {/* Always there, so that a change of its text is read out. */}
        <span role='status' class='sr-only'>
          {summary()}
        </span>
        {/* In the page: Escape and Ctrl+A are listened to only there. */}
        <Show
          when={removal.progress()}
          fallback={
            <Show when={selection.isMode()}>
              <SelectionBar
                ref={setBar}
                selection={selection}
                summary={summary()}
                onRemove={removal.ask}
                onClose={leave}
                onAddedToGroup={finishSelection}
                onNewGroupSaved={showNewGroupOfSelected}
              />
            </Show>
          }
        >
          {(progress) => (
            <RemovalProgressBar
              ref={removal.setProgressBar}
              progress={progress()}
              summary={summary()!}
              onStop={removal.stop}
            />
          )}
        </Show>
        <Show when={removal.plan()}>
          {(plan) => (
            <RemoveSelectedDialog
              plan={plan()}
              open={removal.isAsking()}
              onOpenChange={removal.setIsAsking}
              onConfirm={removal.confirm}
              onCloseAutoFocus={removal.onCloseAutoFocus}
            />
          )}
        </Show>
      </div>
    </InstanceSelectionContext>
  );
};
