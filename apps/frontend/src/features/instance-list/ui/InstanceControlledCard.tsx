import type { Component } from 'solid-js';

import { useNavigate } from '@solidjs/router';
import { createMemo } from 'solid-js';

import type { InstanceCardProps } from '@/features/instance';

import {
  InstanceActionButton,
  InstanceCard,
  InstanceMenu,
  useRunningInstancesContext,
  INSTANCE_ROUTES,
  INSTANCE_CARD_ICON_OVERLAY_CLASS,
} from '@/features/instance';
import { ContextMenuTrigger } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type InstanceControlledCardProps = Pick<
  InstanceCardProps,
  'instance' | 'view'
> & {
  /** The menu and the question before a removal live inside the card. */
  onMenuOpenChange?: (isOpen: boolean) => void;
  onDialogOpenChange?: (isOpen: boolean) => void;
};

export const InstanceControlledCard: Component<InstanceControlledCardProps> = (
  props,
) => {
  const navigate = useNavigate();

  const goToInstancePage = () => {
    navigate(INSTANCE_ROUTES.INSTANCE(props.instance.id));
  };

  const [, { get }] = useRunningInstancesContext();
  const runningInstanceData = createMemo(() => get(props.instance.id));

  const isRow = () => props.view === 'rows';

  return (
    <div class={cn('group relative', { 'p-0.5': !isRow() })}>
      <InstanceMenu
        instance={props.instance}
        onOpenChange={props.onMenuOpenChange}
        onRemoveDialogOpenChange={props.onDialogOpenChange}
      >
        <ContextMenuTrigger
          as={InstanceCard}
          data-context-menu-safe='true'
          data-arrow-nav-item=''
          onClick={goToInstancePage}
          isLoading={runningInstanceData()?.isLoading}
          isRunning={runningInstanceData()?.isRunning}
          instance={props.instance}
          view={props.view}
        />
      </InstanceMenu>

      {/* Lies over the picture, so the button keeps to its corner at any width of the card;
          in a row, at its right edge. */}
      <div
        class={
          isRow()
            ? 'pointer-events-none absolute inset-y-0 right-2 flex items-center'
            : INSTANCE_CARD_ICON_OVERLAY_CLASS
        }
      >
        <InstanceActionButton
          class={cn(
            `
              p-0 pointer-events-auto z-50 opacity-0 transition-opacity
              group-hover:opacity-100
              focus-within:opacity-100
              disabled:opacity-90
            `,
            { 'right-1 bottom-1 absolute': !isRow(), 'size-8': isRow() },
          )}
          instance={props.instance}
        />
      </div>
    </div>
  );
};
