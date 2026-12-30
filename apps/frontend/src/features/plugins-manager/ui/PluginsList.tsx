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
      // As tall as its rows, and scrolls on its own when there are more than fit.
      class={cn(
        'rounded-lg bg-surface max-h-full divide-y self-start overflow-y-auto border',
        props.class,
      )}
      role='group'
      aria-label={t('settings.tab.plugins')}
      {...others}
    >
      <For each={props.plugins}>
        {(plugin) => (
          <button
            class='group w-full shrink-0 text-left focus-visible:outline-none'
            data-plugin-id={plugin.manifest.metadata.id}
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
