import type { Component } from 'solid-js';

import type { PluginCardBaseProps } from '@/features/plugins';

import {
  PluginCard,
  PluginContextMenu,
  usePluginStates,
  useTogglePlugin,
} from '@/features/plugins';
import { ContextMenuTrigger } from '@/shared/ui-kit';

import { useRemovePluginWithConfirmation } from '../lib/useRemovePluginWithConfirmation';

export type PluginControlledCardProps = PluginCardBaseProps & {
  /** The card was pressed: its plugin is the one to show. */
  onSelect: () => void;
};

export const PluginControlledCard: Component<PluginControlledCardProps> = (
  props,
) => {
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
      {/* The button is the trigger: Shift+F10 and the menu key go to what has the focus. */}
      <ContextMenuTrigger
        as='button'
        class='group w-full shrink-0 text-left focus-visible:outline-none'
        data-context-menu-safe='true'
        data-plugin-id={props.plugin.manifest.metadata.id}
        aria-pressed={props.isSelected ? 'true' : 'false'}
        onClick={() => props.onSelect()}
      >
        <PluginCard
          class='
            group-focus-visible:ring-ring group-focus-visible:ring-2
            group-focus-visible:ring-inset
          '
          plugin={props.plugin}
          isSelected={props.isSelected}
        />
      </ContextMenuTrigger>
    </PluginContextMenu>
  );
};
