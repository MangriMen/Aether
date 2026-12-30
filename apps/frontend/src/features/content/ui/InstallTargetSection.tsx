import type { JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import { For, Show } from 'solid-js';

import type { Instance } from '@/features/instance';

export type InstallTargetSectionProps = {
  /** Without one the list stands alone. */
  title?: string;
  instances: readonly Instance[];
  children: (instance: Instance) => JSX.Element;
};

export const InstallTargetSection: Component<InstallTargetSectionProps> = (
  props,
) => (
  <section class='shrink-0'>
    <Show when={props.title}>
      <h3 class='bg-popover py-1.5 text-sm font-medium text-muted-foreground top-0 sticky z-10'>
        {props.title}
      </h3>
    </Show>
    <ul class='divide-y'>
      <For each={props.instances}>{(instance) => props.children(instance)}</For>
    </ul>
  </section>
);
