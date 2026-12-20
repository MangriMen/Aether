import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createMemo, omit } from 'solid-js';

import { Image } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { Plugin } from '../model/plugin';

import { isPluginDisabled } from '../model/pluginState';
import { PluginApiCompatibilityBadge } from './PluginApiCompatibilityBadge';
import { PluginSourceBadge } from './PluginSourceBadge';
import { PluginStateBadge } from './PluginStateBadge';
import { PluginUpdateBadge } from './PluginUpdateBadge';

export type PluginCardBaseProps = {
  plugin: Plugin;
  isSelected?: boolean;
};

export type PluginCardProps = ComponentProps<'div'> & PluginCardBaseProps;

export const PluginCard: Component<PluginCardProps> = (props) => {
  const others = omit(props, 'plugin', 'isSelected', 'class');

  const metadata = createMemo(() => props.plugin.manifest.metadata);
  const authors = createMemo(() => metadata().authors?.join(', '));

  return (
    <div
      class={cn(
        `
          gap-2 rounded-md px-2 py-1 text-sm
          hover:bg-card/hover
          data-active:bg-secondary/secondary
          data-active:hover:bg-secondary/hover
          data-disabled:text-muted-foreground
          flex w-full items-center
        `,
        props.class,
      )}
      data-disabled={isPluginDisabled(props.plugin.state) ? '' : undefined}
      data-active={props.isSelected ? '' : undefined}
      {...others}
    >
      <Image class='h-14 min-h-14 w-max min-w-max' />
      <div class='font-normal flex flex-col truncate'>
        <span class='gap-1 text-base font-medium flex items-center'>
          {metadata().name}
          <PluginApiCompatibilityBadge
            class='text-sm'
            apiVersion={props.plugin.manifest.api.version}
          />
          <PluginUpdateBadge plugin={props.plugin} />
          <PluginStateBadge plugin={props.plugin} />
          <PluginSourceBadge class='text-sm' verified={props.plugin.verified} />
        </span>
        <span class='w-full truncate'>{metadata().description}</span>
        <span class='font-medium w-full truncate'>{authors()}</span>
      </div>
    </div>
  );
};
