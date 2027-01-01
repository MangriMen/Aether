import { Show, type Component } from 'solid-js';

import { ContentCategoryIcon } from '@/features/content';

import type { FilterOption } from '../model/filterGroups';

export type ContentFilterOptionLabelProps = {
  option: FilterOption;
  /** The group draws icons: an option without one keeps its place, so that the names line up. */
  hasIconSlot: boolean;
};

export const ContentFilterOptionLabel: Component<
  ContentFilterOptionLabelProps
> = (props) => (
  <span class='gap-1.5 min-w-0 flex items-start'>
    <Show when={props.hasIconSlot}>
      <span class='size-4 text-muted-foreground shrink-0'>
        <ContentCategoryIcon category={props.option.value} class='size-4' />
      </span>
    </Show>
    <span class='text-sm/4 min-w-0 wrap-anywhere' dir='auto'>
      {props.option.label}
    </span>
  </span>
);
