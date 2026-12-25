import { type Component, omit } from 'solid-js';

import type { PluginCardBaseProps } from '@/features/plugins';

import {
  PluginCard,
  PluginContextMenu,
  usePluginStates,
  useTogglePlugin,
} from '@/features/plugins';
import { ContextMenuTrigger } from '@/shared/ui-kit';

import { useRemovePluginWithConfirmation } from '../lib/useRemovePluginWithConfirmation';

export type PluginControlledCardProps = {
  class?: string;
} & PluginCardBaseProps;

export const PluginControlledCard: Component<PluginControlledCardProps> = (
  props,
) => {
  const others = omit(props, 'plugin');

  const { isDisabled, isLoading, isEnabled } = usePluginStates(
    () => props.plugin.state,
  );

  const { toggle, isBusy } = useTogglePlugin(() => props.plugin);
  const removePlugin = useRemovePluginWithConfirmation();

  const handleRemove = () => {
    void removePlugin(props.plugin);
  };

  return (
    <PluginContextMenu
      onToggleEnabled={toggle}
      onRemove={handleRemove}
      isDisabled={isDisabled()}
      isLoading={isLoading()}
      isBusy={isBusy()}
      isEnabled={isEnabled()}
    >
      <ContextMenuTrigger
        as={PluginCard}
        data-context-menu-safe='true'
        plugin={props.plugin}
        {...others}
      />
    </PluginContextMenu>
  );
};
