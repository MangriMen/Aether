import type { ComponentProps } from '@solidjs/web';

import { type Component, For, omit } from 'solid-js';

import type { Plugin, PluginMetadata } from '@/features/plugins';

import { cn } from '@/shared/utils';

import { PluginControlledCard } from './PluginControlledCard';

export type PluginsListProps = ComponentProps<'div'> & {
  plugins: Plugin[];
  selectedPluginId?: string;
  onPluginSelect?: (pluginId: PluginMetadata['id']) => void;
};

export const PluginsList: Component<PluginsListProps> = (props) => {
  const others = omit(
    props,
    'plugins',
    'selectedPluginId',
    'onPluginSelect',
    'class',
  );

  return (
    <div class={cn('gap-1 flex flex-col', props.class)} {...others}>
      <For each={props.plugins}>
        {(plugin) => (
          <button
            class='w-full text-left'
            onClick={() => props.onPluginSelect?.(plugin.manifest.metadata.id)}
          >
            <PluginControlledCard
              plugin={plugin}
              isSelected={
                props.selectedPluginId === plugin.manifest.metadata.id
              }
            />
          </button>
        )}
      </For>
    </div>
  );
};
