import type { ComponentProps } from '@solidjs/web';

import { type Component, For, omit } from 'solid-js';

import type { Plugin, PluginMetadata } from '@/features/plugins';

import { useTranslation } from '@/shared/i18n';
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

  const [{ t }] = useTranslation();

  return (
    <div
      class={cn('gap-1 flex flex-col', props.class)}
      role='group'
      aria-label={t('settings.tab.plugins')}
      {...others}
    >
      <For each={props.plugins}>
        {(plugin) => (
          <button
            class='group w-full text-left focus-visible:outline-none'
            aria-pressed={
              props.selectedPluginId === plugin.manifest.metadata.id
                ? 'true'
                : 'false'
            }
            onClick={() => props.onPluginSelect?.(plugin.manifest.metadata.id)}
          >
            <PluginControlledCard
              class='
                group-focus-visible:ring-ring group-focus-visible:ring-2
                group-focus-visible:ring-inset
              '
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
