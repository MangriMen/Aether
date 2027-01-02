import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import { DialogHeader } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { SettingsTabsToggle } from './SettingsTabsToggle';

/**
 * The header of a settings dialog: the button of the tabs stands over their icons, and the title,
 * its children, beside it.
 */
export const SettingsTabsHeader: Component<ComponentProps<'div'>> = (props) => {
  const others = omit(props, 'class', 'children');

  return (
    <DialogHeader
      class={cn('gap-1 space-y-0 pl-3 flex-row items-center', props.class)}
      {...others}
    >
      <SettingsTabsToggle />
      {props.children}
    </DialogHeader>
  );
};
