import { type Component, omit } from 'solid-js';

import type { PluginCardBaseProps } from '@/features/plugins';

import {
  PluginCard,
  PluginContextMenu,
  usePluginStates,
  useRemovePlugin,
  useTogglePlugin,
} from '@/features/plugins';
import { ContextMenuTrigger } from '@/shared/ui-kit';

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
  const removePlugin = useRemovePlugin();

  const handleRemove = () => {
    void removePlugin.mutate(props.plugin.manifest.metadata.id);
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
