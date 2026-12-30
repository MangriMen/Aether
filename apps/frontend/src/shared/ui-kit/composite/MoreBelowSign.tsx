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
      // Late: a part still unfolding (`RemovalDependents`, 200ms) is cut off for that long and
      // has nothing more to show.
      class='
        right-6 rounded-full bg-background px-2 gap-1 text-xs animate-in fade-in-0
        fill-mode-backwards pointer-events-none absolute bottom-0 flex
        translate-y-1/2 items-center border delay-200
      '
    >
      <IconMdiChevronDown />
      {labels.moreBelow}
    </span>
  );
};
