import type { JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import { TabsContent } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { InstallTargetTab } from '../lib/useInstallTargetTab';

export type InstallTargetPanelProps = {
  value: InstallTargetTab;
  isActive: boolean;
  class?: string;
  children: JSX.Element;
};

/** Both panels lie in one cell, so the dialog is of one size on either of them. */
export const InstallTargetPanel: Component<InstallTargetPanelProps> = (
  props,
) => (
  <TabsContent
    forceMount
    value={props.value}
    tabindex={-1}
    class={cn(
      'col-start-1 row-start-1 mt-0! flex min-h-0 flex-col',
      props.class,
      { invisible: !props.isActive },
    )}
    inert={!props.isActive}
  >
    {props.children}
  </TabsContent>
);
