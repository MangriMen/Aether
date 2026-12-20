import type { JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import { Show, omit } from 'solid-js';

import type { KobalteDomProps } from '@/shared/ui-kit';

import { cn } from '@/shared/utils';

import { CollapsibleSettingsPane } from './CollapsibleSettingsPane';

export type SettingsPaneProps = KobalteDomProps<'div'> & {
  label?: JSX.Element;
  collapsible?: boolean;
  defaultOpened?: boolean;
  childrenWrapperClass?: string;
};

export const SettingsPane: Component<SettingsPaneProps> = (props) => {
  const others = omit(
    props,
    'label',
    'collapsible',
    'childrenWrapperClass',
    'class',
    'children',
  );

  return (
    <Show
      when={props.collapsible}
      fallback={
        <div
          class={cn(
            `
              gap-4 rounded-md px-0
              md:pl-6
              @container/settings-pane container flex flex-col
            `,
            props.class,
          )}
          {...others}
        >
          <Show when={props.label}>
            <h2 class='pr-6 text-2xl font-semibold'>{props.label}</h2>
          </Show>
          <div
            class={cn(
              'gap-2 pr-6 pb-6 flex grow flex-col overflow-y-auto',
              props.childrenWrapperClass,
            )}
          >
            {props.children}
          </div>
        </div>
      }
    >
      <CollapsibleSettingsPane
        class={cn('@container/settings-pane', props.class)}
        label={props.label}
        children={props.children}
        {...others}
      />
    </Show>
  );
};
