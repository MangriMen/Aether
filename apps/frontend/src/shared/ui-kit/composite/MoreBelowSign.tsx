import type { Component } from 'solid-js';

import IconMdiChevronDown from '~icons/mdi/chevron-down';

import { useUiKitLabels } from '../primitives/UiKitLabels';

/**
 * Says that a scrolling part goes on, which its faint scrollbar does not. It lies on the lower
 * edge: taking room of its own, it would change what it measures.
 */
export const MoreBelowSign: Component = () => {
  const labels = useUiKitLabels();

  return (
    <span
      aria-hidden='true'
      class='
        right-6 rounded-full bg-background px-2 gap-1 text-xs pointer-events-none
        absolute bottom-0 flex translate-y-1/2 items-center border
      '
    >
      <IconMdiChevronDown />
      {labels.moreBelow}
    </span>
  );
};
