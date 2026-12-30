import type { Component } from 'solid-js';

import IconMdiAlert from '~icons/mdi/alert';
import { Show } from 'solid-js';

/** The reason written under an amber install button. */
export const ContentMisfitNote: Component<{ misfit: string | undefined }> = (
  props,
) => (
  <Show when={props.misfit}>
    <p class='gap-1 text-sm text-warning-soft-foreground flex items-center justify-end'>
      <IconMdiAlert class='shrink-0' />
      {props.misfit}
    </p>
  </Show>
);
