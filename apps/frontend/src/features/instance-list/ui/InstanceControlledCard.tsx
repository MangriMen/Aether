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
} from '@/features/instance';
import { ContextMenuTrigger } from '@/shared/ui-kit';

export type InstanceControlledCardProps = Pick<
  InstanceCardProps,
  'instance'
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

  return (
    <div class='group p-0.5 relative'>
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
        />
      </InstanceMenu>

      <InstanceActionButton
        class='
          top-18 right-4 p-0 absolute z-50 opacity-0
          transition-[bottom,opacity]
          group-hover:bottom-1/4 group-hover:opacity-100
          focus-within:bottom-1/4 focus-within:opacity-100
          disabled:opacity-90
        '
        instance={props.instance}
      />
    </div>
  );
};
