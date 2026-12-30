import type { JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import { Show, omit } from 'solid-js';

import type { KobalteDomProps } from '@/shared/ui-kit';

import { cn } from '@/shared/utils';

export type SettingsPaneProps = KobalteDomProps<'div'> & {
  label?: JSX.Element;
  childrenWrapperClass?: string;
};

export const SettingsPane: Component<SettingsPaneProps> = (props) => {
  const others = omit(
    props,
    'label',
    'childrenWrapperClass',
    'class',
    'children',
  );

  return (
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
        <h2 class='pr-6 text-lg font-semibold'>{props.label}</h2>
      </Show>
      {/* `relative`: the hidden inputs of switches are absolute, and focusing one that is not
          held here scrolls the whole window instead of the pane. */}
      <div
        class={cn(
          'min-h-0 gap-3 pr-6 pb-6 relative flex grow flex-col overflow-y-auto',
          props.childrenWrapperClass,
        )}
      >
        {props.children}
      </div>
    </div>
  );
};
