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
  /** Stands beside the title without being a part of the name it gives. */
  titleAddon?: JSX.Element;
  description?: string | JSX.Element;
  /** Id for the title element, when the caller has to provide the label context itself. */
  titleId?: string;
  /** Keep the control under the title at every width, instead of beside it where there is room. */
  isStacked?: boolean;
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
    'titleAddon',
    'description',
    'titleId',
    'isStacked',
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
          'min-h-15 gap-3 px-4 py-3 flex w-full flex-col items-start justify-center',
          {
            [`
              @md/settings-pane:flex-row @md/settings-pane:flex-wrap
              @md/settings-pane:content-center @md/settings-pane:items-center
              @md/settings-pane:justify-start @md/settings-pane:gap-x-6
            `]: !props.isStacked,
          },
          props.class,
        )}
        role={labelId() ? 'group' : undefined}
        aria-labelledby={labelId()}
        {...others}
      >
        {/* A floor in a row, so that a wide control wraps below before the words are crushed. */}
        <div
          class={cn('min-w-0 text-pretty', {
            '@md/settings-pane:min-w-40 @md/settings-pane:flex-1':
              !props.isStacked,
          })}
        >
          <Show when={props.title}>
            <div class='gap-1 flex items-center'>
              <FieldLabel id={titleId()} class='text-sm font-medium'>
                {props.title}
              </FieldLabel>
              {props.titleAddon}
            </div>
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
