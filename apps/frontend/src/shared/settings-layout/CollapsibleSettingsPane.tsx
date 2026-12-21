import type { JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import IconMdiChevronDown from '~icons/mdi/chevron-down';
import { createSignal, omit } from 'solid-js';

import type { KobalteDomProps } from '@/shared/ui-kit';

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type CollapsibleSettingsPaneProps = KobalteDomProps<'div'> & {
  label?: JSX.Element;
  defaultOpened?: boolean;
};

export const CollapsibleSettingsPane: Component<
  CollapsibleSettingsPaneProps
> = (props) => {
  const others = omit(props, 'label', 'defaultOpened', 'class', 'children');

  // Follows `defaultOpened`; the user's toggling overwrites it in between.
  const [isOpened, setIsOpened] = createSignal(() => !!props.defaultOpened);

  return (
    <Collapsible
      open={isOpened()}
      onOpenChange={setIsOpened}
      class={cn(
        'gap-2 rounded-md bg-card/card px-6 py-4 flex flex-col',
        props.class,
      )}
      {...others}
    >
      <CollapsibleTrigger class='justify-center text-left'>
        <div class='flex justify-between'>
          <h2 class='text-xl font-bold'>{props.label}</h2>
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
      <CollapsibleContent>{props.children}</CollapsibleContent>
    </Collapsible>
  );
};
