import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { Show, splitProps } from 'solid-js';

import type { Plugin } from '@/features/plugins';

import { useThemeContext } from '@/features/appearance';
import { Separator } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { PluginDetails } from './PluginDetails';

import { usePluginSelection } from '../lib/usePluginSelection';
import { PluginsList } from './PluginsList';

export type PluginsViewProps = ComponentProps<'div'> & {
  pluginDetails: Component<ComponentProps<typeof PluginDetails>>;
  plugins?: Plugin[];
  isLoading?: boolean;
};

export const PluginsView: Component<PluginsViewProps> = (props) => {
  const [local, others] = splitProps(props, [
    'plugins',
    'isLoading',
    'pluginDetails',
    'class',
  ]);

  const [themeContext] = useThemeContext();

  const {
    selectedPluginId,
    selectedPlugin,
    hasSelectedPlugin,
    selectPluginAnimated,
    unselectPluginAnimated,
  } = usePluginSelection(
    () => local.plugins,
    () => !themeContext.disableAnimations,
  );

  return (
    <div
      class={cn('relative flex overflow-hidden', local.class)}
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
        plugins={local.plugins}
        isLoading={local.isLoading}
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
        <Show when={selectedPlugin()}>
          {(plugin) => <local.pluginDetails class='flex-1' plugin={plugin()} />}
        </Show>
      </div>
    </div>
  );
};
