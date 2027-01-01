import type { ComponentProps } from '@solidjs/web';

import { type Component, omit } from 'solid-js';

import { usePluginSettings, type Plugin } from '@/features/plugins';
import { QueryBoundary, SkeletonList } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { PluginRestartNotice } from './PluginRestartNotice';
import { PluginSettingsBody } from './PluginSettingsBody';

export type PluginSettingsTabProps = ComponentProps<'div'> & {
  plugin: Plugin;
};

export const PluginSettingsTab: Component<PluginSettingsTabProps> = (props) => {
  const others = omit(props, 'plugin', 'class');

  const pluginSettings = usePluginSettings(
    () => props.plugin.manifest.metadata.id,
  );

  let tab: HTMLDivElement | undefined;

  return (
    <div
      ref={(element) => (tab = element)}
      class={cn(
        `
          gap-2 flex grow flex-col overflow-y-auto
          focus-visible:ring-ring focus-visible:ring-2
          focus-visible:outline-none focus-visible:ring-inset
        `,
        props.class,
      )}
      tabindex={-1}
      {...others}
    >
      <PluginRestartNotice plugin={props.plugin} />
      <QueryBoundary
        query={pluginSettings}
        fallback={<SkeletonList itemsCount={2} class='h-20 rounded-md' />}
        errorVariant='inline'
      >
        {(view) => (
          <PluginSettingsBody
            plugin={props.plugin}
            view={view()}
            returnFocusTo={() => tab}
          />
        )}
      </QueryBoundary>
    </div>
  );
};
