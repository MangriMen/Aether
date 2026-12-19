import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import IconMdiChevronDown from '~icons/mdi/chevron-down';
import { createSignal, splitProps } from 'solid-js';

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Image,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type {
  ContentProviderCapability,
  ImporterCapability,
  UpdaterCapability,
} from '../model/pluginCapabilities';

export type PluginImporterProps = ComponentProps<'div'> & {
  capability:
    | ImporterCapability
    | UpdaterCapability
    | ContentProviderCapability;
};

export const PluginCapabilityCard: Component<PluginImporterProps> = (props) => {
  const [local, others] = splitProps(props, ['capability', 'class']);

  const [isOpened, setIsOpened] = createSignal(false);

  return (
    <Collapsible
      class={cn('rounded-md bg-card/card p-2 flex flex-col', local.class)}
      open={isOpened()}
      onOpenChange={setIsOpened}
      {...others}
    >
      <CollapsibleTrigger class='gap-2 flex items-center'>
        <Image class='size-8 border' src={local.capability.icon ?? undefined} />
        <span class='gap-1 inline-flex items-center'>
          <span>{local.capability.name}</span>
          <span class='text-muted-foreground'>({local.capability.id})</span>
        </span>
        <IconMdiChevronDown
          class={cn('ml-auto rotate-0 transition-transform', {
            '-rotate-180': isOpened(),
          })}
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <span class='ml-0.5 text-sm text-muted-foreground'>
          {local.capability.description}
        </span>
      </CollapsibleContent>
    </Collapsible>
  );
};
