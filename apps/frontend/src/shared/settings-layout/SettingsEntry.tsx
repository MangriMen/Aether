import type { JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import {
  createContext,
  createMemo,
  createUniqueId,
  Show,
  useContext,
  omit,
} from 'solid-js';

import type { KobalteDomProps } from '@/shared/ui-kit';

import { FieldLabel } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type SettingsEntryProps = KobalteDomProps<'div'> & {
  title?: string | JSX.Element;
  description?: string | JSX.Element;
  variant?: 'card';
  /** Id for the title element, when the caller has to provide the label context itself. */
  titleId?: string;
};

// A default value: controls are also used outside any settings entry.
export const SettingsEntryTitleContext = createContext<
  () => string | undefined
>(() => undefined);

/** Props naming a control after the title of the settings entry it sits in. */
export const useSettingsEntryLabel = (): { 'aria-labelledby'?: string } => {
  const titleId = useContext(SettingsEntryTitleContext);

  return {
    get 'aria-labelledby'() {
      return titleId();
    },
  };
};

export const SettingsEntry: Component<SettingsEntryProps> = (props) => {
  const others = omit(
    props,
    'title',
    'description',
    'variant',
    'titleId',
    'class',
    'children',
  );

  const generatedTitleId = createUniqueId();
  const titleId = createMemo(() => props.titleId ?? generatedTitleId);
  const labelId = createMemo(() => (props.title ? titleId() : undefined));

  return (
    <SettingsEntryTitleContext value={labelId}>
      <div
        class={cn(
          `
        gap-8
        @sm/settings-pane:flex-row @sm/settings-pane:items-center
        flex w-full flex-col justify-between
      `,
          props.class,
          {
            'bg-card/card p-4 rounded-md border': props.variant === 'card',
          },
        )}
        role={labelId() ? 'group' : undefined}
        aria-labelledby={labelId()}
        {...others}
      >
        <div class='text-pretty'>
          <Show when={props.title}>
            <FieldLabel id={titleId()} class='text-lg font-medium'>
              {props.title}
            </FieldLabel>
          </Show>
          <Show when={props.description}>
            {/* Not a `p`: a description may hold blocks, as a load error */}
            <div class='text-sm text-muted-foreground whitespace-pre-line'>
              {props.description}
            </div>
          </Show>
        </div>
        {props.children}
      </div>
    </SettingsEntryTitleContext>
  );
};
