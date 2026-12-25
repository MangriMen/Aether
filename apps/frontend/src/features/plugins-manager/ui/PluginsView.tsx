import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { Show, omit } from 'solid-js';

import type { Plugin } from '@/features/plugins';

import { useThemeContext } from '@/features/appearance';
import { Separator } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { PluginDetails } from './PluginDetails';

import { usePluginSelection } from '../lib/usePluginSelection';
import { PluginsList } from './PluginsList';

export type PluginsViewProps = ComponentProps<'div'> & {
  pluginDetails: Component<ComponentProps<typeof PluginDetails>>;
  plugins: Plugin[];
};

export const PluginsView: Component<PluginsViewProps> = (props) => {
  const others = omit(props, 'plugins', 'pluginDetails', 'class');

  const [themeContext] = useThemeContext();

  const {
    selectedPluginId,
    selectedPlugin,
    hasSelectedPlugin,
    selectPluginAnimated,
    unselectPluginAnimated,
  } = usePluginSelection(
    () => props.plugins,
    () => !themeContext.disableAnimations,
  );

  return (
    <div
      class={cn('relative flex overflow-hidden', props.class)}
      style={{ '--min-list-width': '18rem' }}
      {...others}
    >
      <PluginsList
        class={cn(
          `
            max-w-full min-w-(--min-list-width) shrink-0 grow p-px
            transition-[max-width] duration-200
          `,
          {
            'max-w-(--min-list-width)': hasSelectedPlugin(),
          },
        )}
        plugins={props.plugins}
        selectedPluginId={selectedPluginId()}
        onPluginSelect={selectPluginAnimated}
      />

      <div
        class={cn(
          `
            inset-y-0 right-0 absolute left-(--min-list-width) flex
            translate-x-full opacity-0 transition-[transform,opacity]
            duration-200
          `,
          {
            'translate-x-0 opacity-100': hasSelectedPlugin(),
          },
        )}
        onTransitionEnd={unselectPluginAnimated}
      >
        <Separator class='ml-4 shrink-0' orientation='vertical' />
        {/* Made anew for each plugin, keyed by id: a refetch writes the list in place, and
          its items are matched by position, so the plugin object is not a key. */}
        <Show when={selectedPluginId()} keyed>
          {(_pluginId) => (
            <Show when={selectedPlugin()}>
              {(plugin) => (
                <props.pluginDetails class='min-w-0 flex-1' plugin={plugin()} />
              )}
            </Show>
          )}
        </Show>
      </div>
    </div>
  );
};
