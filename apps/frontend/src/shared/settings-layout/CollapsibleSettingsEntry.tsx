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
  const others = omit(
    props,
    'collapsibleContent',
    'variant',
    'class',
    'children',
  );

  const [isOpened, setIsOpened] = createSignal(false);
  // The trigger renders its children outside the entry's own context, so provide it here.
  const titleId = createUniqueId();
  const labelId = createMemo(() => (props.title ? titleId : undefined));

  return (
    <Collapsible
      class={cn('flex flex-col', props.class, {
        'bg-card/card rounded-md hover:bg-card/hover border':
          props.variant === 'card',
      })}
      open={isOpened()}
      onOpenChange={setIsOpened}
      {...others}
    >
      <CollapsibleTrigger
        class='p-4'
        as={SettingsEntry}
        tabIndex={-1}
        titleId={titleId}
        aria-labelledby={labelId()}
        {...others}
      >
        <div class='gap-1 flex items-center'>
          <SettingsEntryTitleContext.Provider value={labelId}>
            {props.children}
          </SettingsEntryTitleContext.Provider>

          <CollapsibleIcon
            open={isOpened()}
            aria-labelledby={labelId()}
            aria-expanded={isOpened() ? 'true' : 'false'}
          />
        </div>
      </CollapsibleTrigger>
      <CollapsibleContent class='gap-4 pb-4 flex flex-col'>
        {props.collapsibleContent}
      </CollapsibleContent>
    </Collapsible>
  );
};
