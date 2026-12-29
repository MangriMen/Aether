import type { Component } from 'solid-js';

import { useMatch } from '@solidjs/router';
import { createEffect, createMemo, createSignal, For, Show } from 'solid-js';

import {
  INSTANCE_ROUTE_PATTERNS,
  useInstances,
  type Instance,
} from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { cn } from '@/shared/utils';

import {
  MAX_RECENT_INSTANCES,
  selectRecentInstances,
} from '../model/recentInstances';
import { RecentInstanceRow } from './RecentInstanceRow';

/** The height of the heading, and of a row with the gap above it. */
const HEADING_HEIGHT = 36;
const ROW_HEIGHT = 48;

export type RecentInstancesProps = {
  /** Writes the names beside the icons. */
  isExpanded: boolean;
  onSelect: () => void;
  class?: string;
  rowClass?: string;
  /** Marks the row whose page is shown. */
  currentClass?: string;
};

export const RecentInstances: Component<RecentInstancesProps> = (props) => {
  const [{ t }] = useTranslation();

  const instances = useInstances();

  const [container, setContainer] = createSignal<HTMLElement>();
  const [height, setHeight] = createSignal(0);

  // Not `createElementSize`: a memo that is first to read its size never hears of a change.
  createEffect(
    () => container(),
    (element) => {
      if (!element) {
        return;
      }

      const measure = () => setHeight(element.getBoundingClientRect().height);
      const observer = new ResizeObserver(measure);

      measure();
      observer.observe(element);

      return () => observer.disconnect();
    },
  );

  // As many as the free height holds, so that nothing is cut off or scrolled.
  const limit = createMemo(() =>
    Math.min(
      MAX_RECENT_INSTANCES,
      Math.max(0, Math.floor((height() - HEADING_HEIGHT) / ROW_HEIGHT)),
    ),
  );

  // The instance page and what opens over it.
  const match = useMatch(() => `${INSTANCE_ROUTE_PATTERNS.INSTANCE}/*rest`);
  const currentId = createMemo(() => match()?.params['id']);

  const [menuId, setMenuId] = createSignal<string | null>(null);
  const [cardId, setCardId] = createSignal<string | null>(null);

  const recent = createMemo((previous: Instance[] | undefined) =>
    selectRecentInstances(instances.data() ?? [], {
      limit: limit(),
      previousIds: previous?.map((instance) => instance.id) ?? [],
      // A row with its menu open stays: the menu would go with it.
      requiredIds: [menuId(), currentId()],
    }),
  );

  const toggle = (setId: typeof setMenuId, id: string) => (isOpen: boolean) => {
    setId((current) => {
      if (isOpen) {
        return id;
      }

      // A neighbour may have taken the place already.
      return current === id ? null : current;
    });
  };

  return (
    // Takes the free height whatever is in it: that height decides how many rows there are.
    <div ref={setContainer} class={cn('min-h-0 flex-1', props.class)}>
      <Show when={recent().length > 0}>
        <div class='gap-2 flex flex-col'>
          <h2
            class={cn(
              'h-7 px-2 pt-2 text-sm font-medium text-muted-foreground truncate',
              !props.isExpanded && 'invisible',
            )}
          >
            {t('navigation.recent')}
          </h2>
          <For each={recent()}>
            {(instance) => (
              <RecentInstanceRow
                instance={instance}
                isExpanded={props.isExpanded}
                isCurrent={currentId() === instance.id}
                onSelect={props.onSelect}
                isCardOpen={cardId() === instance.id}
                isAnyCardOpen={cardId() !== null}
                onCardOpenChange={toggle(setCardId, instance.id)}
                isMenuOpen={menuId() === instance.id}
                onMenuOpenChange={toggle(setMenuId, instance.id)}
                class={props.rowClass}
                currentClass={props.currentClass}
              />
            )}
          </For>
        </div>
      </Show>
    </div>
  );
};
