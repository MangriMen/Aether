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

import { cleanPluginText } from '../model/pluginText';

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
      class={cn(
        'rounded-md bg-surface p-2 flex shrink-0 flex-col border',
        props.class,
      )}
      open={isOpened()}
      onOpenChange={setIsOpened}
      {...others}
    >
      <CollapsibleTrigger
        class='
          gap-2 rounded-sm flex items-center text-left
          focus-visible:ring-ring focus-visible:ring-2
          focus-visible:outline-none focus-visible:ring-inset
        '
      >
        <Image
          class='size-8 shrink-0 border'
          src={props.capability.icon ?? undefined}
        />
        <span class='min-w-0 wrap-anywhere'>
          <bdi>{cleanPluginText(props.capability.name)}</bdi>{' '}
          <span class='text-muted-foreground'>({props.capability.id})</span>
        </span>
        <IconMdiChevronDown
          class={cn(
            'duration-small ml-auto shrink-0 rotate-0 transition-transform',
            { '-rotate-180': isOpened() },
          )}
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <span class='ml-0.5 text-sm wrap-anywhere text-muted-foreground'>
          {props.capability.description}
        </span>
      </CollapsibleContent>
    </Collapsible>
  );
};
