import type { ComponentProps, JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import IconMdiChevronDown from '~icons/mdi/chevron-down';
import { createEffect, createSignal, splitProps } from 'solid-js';

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type CollapsibleSettingsPaneProps = ComponentProps<'div'> & {
  label?: JSX.Element;
  defaultOpened?: boolean;
};

export const CollapsibleSettingsPane: Component<
  CollapsibleSettingsPaneProps
> = (props) => {
  const [local, others] = splitProps(props, [
    'label',
    'defaultOpened',
    'class',
    'children',
  ]);

  const [isOpened, setIsOpened] = createSignal(true);

  createEffect(() => {
    setIsOpened(!!local.defaultOpened);
  });

  return (
    <Collapsible
      open={isOpened()}
      onOpenChange={setIsOpened}
      class={cn(
        'gap-2 rounded-md bg-card/card px-6 py-4 flex flex-col',
        local.class,
      )}
      {...others}
    >
      <CollapsibleTrigger class='justify-center text-left'>
        <div class='flex justify-between'>
          <h2 class='text-xl font-bold'>{local.label}</h2>
          <IconMdiChevronDown
            class={cn(
              'text-2xl aspect-square h-full -rotate-180 transition-transform',
              {
                'rotate-0': isOpened(),
              },
            )}
          />
        </div>
      </CollapsibleTrigger>
      <CollapsibleContent>{local.children}</CollapsibleContent>
    </Collapsible>
  );
};
