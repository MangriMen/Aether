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
  getInstanceCardOverlayClass,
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
  // Buttons that cannot be pressed would stand out all over the list. One that shows an
  // install or a launch going on stays in sight.
  const isHiddenTillHover = () =>
    props.instance.installStage === 'not_installed';

  return (
    <div class='group relative' data-flight-scope={props.instance.id}>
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
      <div class={getInstanceCardOverlayClass(props.view)}>
        <InstanceActionButton
          class={cn(
            `
              p-0 pointer-events-auto z-50 opacity-0 transition-opacity
              group-hover:opacity-100
              focus-within:opacity-100 focus-visible:transition-none
            `,
            {
              'disabled:opacity-90': !isHiddenTillHover(),
              // By name: a disabled button has an opacity of its own, which would show it.
              'disabled:opacity-0 group-hover:disabled:opacity-90':
                isHiddenTillHover(),
              'right-1 bottom-1 absolute': !isRow(),
              'size-8': isRow(),
            },
          )}
          instance={props.instance}
          flies
          // Under the button it would cover the rows the pointer is going to next.
          placement={isRow() ? 'left' : 'bottom'}
        />
      </div>
    </div>
  );
};
