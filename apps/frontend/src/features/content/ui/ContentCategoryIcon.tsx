import { Dynamic } from '@solidjs/web';
import { Show, type Component } from 'solid-js';

import { getCategoryIcon } from '../model/categoryIcons';

export type ContentCategoryIconProps = {
  category: string;
  class?: string;
};

/** Says nothing of its own: the name of the category always stands beside it. */
export const ContentCategoryIcon: Component<ContentCategoryIconProps> = (
  props,
) => (
  <Show when={getCategoryIcon(props.category)}>
    {(icon) => (
      <Dynamic component={icon()} class={props.class} aria-hidden='true' />
    )}
  </Show>
);
