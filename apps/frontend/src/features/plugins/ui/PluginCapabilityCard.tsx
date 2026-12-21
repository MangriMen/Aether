import type { Component } from 'solid-js';

import IconMdiChevronDown from '~icons/mdi/chevron-down';
import { createSignal, omit } from 'solid-js';

import type { KobalteDomProps } from '@/shared/ui-kit';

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

export type PluginImporterProps = KobalteDomProps<'div'> & {
  capability:
    | ImporterCapability
    | UpdaterCapability
    | ContentProviderCapability;
};

export const PluginCapabilityCard: Component<PluginImporterProps> = (props) => {
  const others = omit(props, 'capability', 'class');

  const [isOpened, setIsOpened] = createSignal(false);

  return (
    <Collapsible
      class={cn('rounded-md bg-card/card p-2 flex flex-col', props.class)}
      open={isOpened()}
      onOpenChange={setIsOpened}
      {...others}
    >
      <CollapsibleTrigger class='gap-2 flex items-center'>
        <Image class='size-8 border' src={props.capability.icon ?? undefined} />
        <span class='gap-1 inline-flex items-center'>
          <span>{props.capability.name}</span>
          <span class='text-muted-foreground'>({props.capability.id})</span>
        </span>
        <IconMdiChevronDown
          class={cn('ml-auto rotate-0 transition-transform', {
            '-rotate-180': isOpened(),
          })}
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <span class='ml-0.5 text-sm text-muted-foreground'>
          {props.capability.description}
        </span>
      </CollapsibleContent>
    </Collapsible>
  );
};
