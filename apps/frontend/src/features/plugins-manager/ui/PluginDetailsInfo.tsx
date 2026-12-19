import type { ComponentProps } from '@solidjs/web';

import { createMemo, splitProps, type Component } from 'solid-js';

import { PluginInfoHeader, type Plugin } from '@/features/plugins';
import { cn } from '@/shared/utils';

export type PluginDetailsInfoProps = ComponentProps<'div'> & {
  plugin: Plugin;
};

export const PluginDetailsInfo: Component<PluginDetailsInfoProps> = (props) => {
  const [local, others] = splitProps(props, ['plugin', 'class']);

  const metadata = createMemo(() => local.plugin.manifest.metadata);
  const authorsStr = createMemo(() => metadata().authors?.join(', '));

  return (
    <div class={cn('flex flex-col', local.class)} {...others}>
      <PluginInfoHeader
        name={metadata().name}
        version={metadata().version}
        apiVersion={local.plugin.manifest.api.version}
        verified={local.plugin.verified}
        plugin={local.plugin}
        authors={authorsStr()}
        description={metadata().description}
      />
    </div>
  );
};
