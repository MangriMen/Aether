import type { ComponentProps } from '@solidjs/web';

import { useQueryClient } from '@tanstack/solid-query';
import { onSettled, type Component, omit } from 'solid-js';

import { pluginsCache, type Plugin } from '@/features/plugins';
import { Image, Separator } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { PluginDetailsActions } from './PluginDetailsActions';
import { PluginDetailsBody } from './PluginDetailsBody';
import { PluginDetailsInfo } from './PluginDetailsInfo';

export type PluginDetailsProps = ComponentProps<'div'> & {
  plugin: Plugin;
};

export const PluginDetails: Component<PluginDetailsProps> = (props) => {
  const others = omit(props, 'plugin', 'class');

  const queryClient = useQueryClient();

  const pluginId = () => props.plugin.manifest.metadata.id;

  onSettled(() => {
    void pluginsCache.prefetch.settings(queryClient, pluginId());
  });

  return (
    // Scrolls as a whole when the header leaves the tabs under it too little room.
    <div
      class={cn('gap-4 flex flex-col overflow-y-auto', props.class)}
      {...others}
    >
      <div class='ml-4 gap-3 flex shrink-0 items-start'>
        <Image class='size-16 shrink-0' />
        <div class='min-w-0 gap-2 flex flex-col'>
          <PluginDetailsInfo plugin={props.plugin} />
          <PluginDetailsActions plugin={props.plugin} />
        </div>
      </div>

      <Separator class='shrink-0' />

      <PluginDetailsBody class='ml-4 min-h-64' plugin={props.plugin} />
    </div>
  );
};
