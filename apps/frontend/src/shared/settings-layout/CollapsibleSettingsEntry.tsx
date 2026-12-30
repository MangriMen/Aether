import type { JSX } from '@solidjs/web';

import {
  createMemo,
  createSignal,
  createUniqueId,
  type Component,
  omit,
} from 'solid-js';

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  CollapsibleIcon,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import {
  SettingsEntry,
  SettingsEntryTitleContext,
  type SettingsEntryProps,
} from './SettingsEntry';

export type CollapsibleSettingsEntryProps = SettingsEntryProps & {
  collapsibleContent?: JSX.Element;
};

export const CollapsibleSettingsEntry: Component<
  CollapsibleSettingsEntryProps
> = (props) => {
  const others = omit(props, 'collapsibleContent', 'class', 'children');

  const [isOpened, setIsOpened] = createSignal(false);
  // The trigger renders its children outside the entry's own context, so provide it here.
  const titleId = createUniqueId();
  const labelId = createMemo(() => (props.title ? titleId : undefined));

  return (
    <Collapsible
      class={cn('flex flex-col', props.class)}
      open={isOpened()}
      onOpenChange={setIsOpened}
    >
      <CollapsibleTrigger
        class='duration-color cursor-pointer transition-colors hover:bg-secondary/hover'
        as={SettingsEntry}
        tabindex={-1}
        titleId={titleId}
        aria-labelledby={labelId()}
        {...others}
      >
        <div class='gap-1 flex items-center'>
          <SettingsEntryTitleContext value={labelId}>
            {props.children}
          </SettingsEntryTitleContext>

          <CollapsibleIcon
            open={isOpened()}
            aria-labelledby={labelId()}
            aria-expanded={isOpened() ? 'true' : 'false'}
          />
        </div>
      </CollapsibleTrigger>
      <CollapsibleContent class='flex flex-col divide-y border-t'>
        {props.collapsibleContent}
      </CollapsibleContent>
    </Collapsible>
  );
};
