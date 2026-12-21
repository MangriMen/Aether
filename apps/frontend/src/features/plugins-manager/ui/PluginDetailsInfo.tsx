import type { ComponentProps } from '@solidjs/web';

import { createMemo, type Component, omit } from 'solid-js';

import { PluginInfoHeader, type Plugin } from '@/features/plugins';
import { cn } from '@/shared/utils';

export type PluginDetailsInfoProps = ComponentProps<'div'> & {
  plugin: Plugin;
};

export const PluginDetailsInfo: Component<PluginDetailsInfoProps> = (props) => {
  const others = omit(props, 'plugin', 'class');

  const metadata = createMemo(() => props.plugin.manifest.metadata);
  const authorsStr = createMemo(() => metadata().authors?.join(', '));

  return (
    <div class={cn('flex flex-col', props.class)} {...others}>
      <PluginInfoHeader
        name={metadata().name}
        version={metadata().version}
        apiVersion={props.plugin.manifest.api.version}
        verified={props.plugin.verified}
        plugin={props.plugin}
        authors={authorsStr()}
        description={metadata().description}
      />
    </div>
  );
};
