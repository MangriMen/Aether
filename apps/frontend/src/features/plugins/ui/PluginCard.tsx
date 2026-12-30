import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createMemo, omit } from 'solid-js';

import { Image } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { Plugin } from '../model/plugin';

import { isPluginDisabled } from '../model/pluginState';
import { cleanPluginText } from '../model/pluginText';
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
          gap-3 px-3 py-2 text-sm
          hover:bg-secondary/hover
          data-active:bg-selected
          data-disabled:text-muted-foreground
          duration-color flex w-full items-center transition-colors
        `,
        props.class,
      )}
      data-disabled={isPluginDisabled(props.plugin.state) ? '' : undefined}
      data-active={props.isSelected ? '' : undefined}
      {...others}
    >
      <Image class='size-12 shrink-0' />
      <div class='min-w-0 font-normal flex flex-col'>
        <span class='min-w-0 gap-1 text-sm font-medium flex items-center'>
          <bdi class='truncate'>{cleanPluginText(metadata().name)}</bdi>
          <PluginApiCompatibilityBadge
            class='text-sm'
            apiVersion={props.plugin.manifest.api.version}
          />
          <PluginUpdateBadge plugin={props.plugin} />
          <PluginStateBadge plugin={props.plugin} />
          <PluginSourceBadge class='text-sm' verified={props.plugin.verified} />
        </span>
        <span class='w-full truncate text-muted-foreground'>
          <bdi>{metadata().description}</bdi>
        </span>
        <span class='w-full truncate text-muted-foreground'>
          <bdi>{cleanPluginText(authors() ?? '')}</bdi>
        </span>
      </div>
    </div>
  );
};
