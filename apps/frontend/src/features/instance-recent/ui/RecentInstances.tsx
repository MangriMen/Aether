import type { Component } from 'solid-js';

import { createElementSize } from '@solid-primitives/resize-observer';
import { useMatch } from '@solidjs/router';
import { createEffect, createMemo, createSignal, For, Show } from 'solid-js';

import {
  INSTANCE_ROUTE_PATTERNS,
  useInstances,
  type Instance,
} from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { Separator } from '@/shared/ui-kit';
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
  rowClass?: string;
  /** Marks the row whose page is shown. */
  currentClass?: string;
  /** How far the install of an instance is, 0 to 1; `null` when nothing counts it. */
  getInstallFraction?: (instanceId: string) => number | null;
};

export const RecentInstances: Component<RecentInstancesProps> = (props) => {
  const [{ t }] = useTranslation();

  const instances = useInstances();

  const [container, setContainer] = createSignal<HTMLElement>();
  const size = createElementSize(container);

  // As many as the free height holds, so that nothing is cut off or scrolled.
  const limit = createMemo(() => {
    const rows = Math.floor(((size.height ?? 0) - HEADING_HEIGHT) / ROW_HEIGHT);

    return Math.min(MAX_RECENT_INSTANCES, Math.max(0, rows));
  });

  // The instance page and what opens over it.
  const match = useMatch(() => `${INSTANCE_ROUTE_PATTERNS.INSTANCE}/*rest`);
  const currentId = createMemo(() => match()?.params['id']);

  const [menuId, setMenuId] = createSignal<string | null>(null);
  const [dialogId, setDialogId] = createSignal<string | null>(null);
  const [cardId, setCardId] = createSignal<string | null>(null);

  const recent = createMemo((previous: Instance[] | undefined) =>
    selectRecentInstances(instances.data() ?? [], {
      limit: limit(),
      previousIds: previous?.map((instance) => instance.id) ?? [],
      // A row with its menu or dialog open stays: they would go with it.
      requiredIds: [menuId(), dialogId(), currentId()],
    }),
  );

  // A card that is no longer shown would otherwise come back by itself.
  createEffect(
    () =>
      cardId() !== null &&
      (props.isExpanded ||
        !recent().some((instance) => instance.id === cardId())),
    (isGone) => {
      if (isGone) {
        setCardId(null);
      }
    },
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
    <div ref={setContainer} class='min-h-0 flex-1'>
      <Show when={recent().length > 0}>
        <div class='gap-2 flex flex-col'>
          {/* One height for the heading and for the line in its place, so that
              the rows do not move when the sidebar is expanded. */}
          <div class='relative h-7'>
            <h2
              class={cn(
                'h-7 px-2 pt-2 text-sm font-medium text-muted-foreground truncate',
                !props.isExpanded && 'invisible',
              )}
            >
              {t('navigation.recent')}
            </h2>
            {/* Halfway between the button above and the first row. */}
            <Show when={!props.isExpanded}>
              <Separator class='inset-x-0 top-4.25 absolute' />
            </Show>
          </div>
          <For each={recent()}>
            {(instance) => (
              <RecentInstanceRow
                instance={instance}
                installFraction={
                  props.getInstallFraction?.(instance.id) ?? null
                }
                isExpanded={props.isExpanded}
                isCurrent={currentId() === instance.id}
                onSelect={props.onSelect}
                isCardOpen={cardId() === instance.id}
                isAnyCardOpen={cardId() !== null}
                onCardOpenChange={toggle(setCardId, instance.id)}
                isMenuOpen={menuId() === instance.id}
                onMenuOpenChange={toggle(setMenuId, instance.id)}
                onDialogOpenChange={toggle(setDialogId, instance.id)}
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
