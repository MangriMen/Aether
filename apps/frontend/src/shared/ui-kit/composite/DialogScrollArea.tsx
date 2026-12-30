import { Show, type ParentComponent } from 'solid-js';

import { cn } from '@/shared/utils';

import { useHasMoreBelow } from '../lib/useHasMoreBelow';
import { useUiKitLabels } from '../primitives/UiKitLabels';
import { MoreBelowSign } from './MoreBelowSign';

// The region is the focus trap's first stop, and the trap listens for Shift+Tab on it. Coming
// from inside, that key would jump to the last button instead of the previous control. A native
// listener: a delegated one would run after the trap's.
const keepTabFromTrap = (element: HTMLElement) => {
  element.addEventListener('keydown', (event) => {
    if (event.key === 'Tab') {
      event.stopPropagation();
    }
  });
};

/**
 * The part of a dialog that scrolls, between a title and buttons that stay. It takes focus, or
 * the keyboard could not scroll it while the focus trap is on.
 */
export const DialogScrollArea: ParentComponent<{
  class?: string;
  /** What scrolls, for a screen reader; the details of a request by default. */
  label?: string;
}> = (props) => {
  const labels = useUiKitLabels();
  const [hasMoreBelow, scrollerRef] = useHasMoreBelow();

  return (
    <div class='min-h-0 relative flex flex-col'>
      <div
        ref={scrollerRef}
        role='region'
        aria-label={props.label ?? labels.dialogContent}
        // A scroller has to be focusable to be scrolled by the keyboard.
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabindex={0}
        class={cn(
          `
            min-h-0 gap-3 py-2 pr-1 flex flex-col overflow-y-auto border-y
            focus-visible:ring-ring focus-visible:ring-2
            focus-visible:outline-none focus-visible:ring-inset
          `,
          props.class,
        )}
      >
        <div ref={keepTabFromTrap} class='contents'>
          {props.children}
        </div>
      </div>
      <Show when={hasMoreBelow()}>
        <MoreBelowSign />
      </Show>
    </div>
  );
};
