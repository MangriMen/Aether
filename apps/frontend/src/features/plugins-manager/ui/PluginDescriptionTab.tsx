import type { ComponentProps } from '@solidjs/web';

import { Show, type Component, omit } from 'solid-js';

import { usePluginReadme } from '@/features/plugins';
import { MarkdownRenderer } from '@/shared/markdown';
import { loadedData } from '@/shared/query';
import { cn } from '@/shared/utils';

import type { PluginDetailsTabProps } from '../model/pluginDetailsTabs';

export type PluginDescriptionTabProps = ComponentProps<'div'> &
  PluginDetailsTabProps;

/** The plugin's README. The text is the plugin author's: it is sanitized like any other. */
export const PluginDescriptionTab: Component<PluginDescriptionTabProps> = (
  props,
) => {
  const others = omit(props, 'plugin', 'class');

  const readme = usePluginReadme(
    () => props.plugin.manifest.metadata.id,
    () => props.plugin.manifest.metadata.version,
  );

  return (
    <div class={cn('overflow-y-auto', props.class)} {...others}>
      <Show when={loadedData(readme)}>
        {(text) => (
          <div class='rounded-md bg-card/card max-w-full overflow-auto border'>
            <MarkdownRenderer class='p-4' children={text()} />
          </div>
        )}
      </Show>
    </div>
  );
};
