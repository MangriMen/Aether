import type { JSX } from '@solidjs/web';
import type { ParentComponent } from 'solid-js';

/** A folded part of what a dialog tells or asks. */
export const DialogDisclosure: ParentComponent<{
  label: JSX.Element;
  onToggle?: (isOpen: boolean) => void;
  /** On a page there is no trap, and `details` as a stop of its own would do nothing. */
  isOnPage?: boolean;
}> = (props) => (
  // `shrink-0`: in the scrolling column it must be scrolled, not squeezed.
  // `tabindex`: the dialog's focus trap counts `details` itself as a stop and would put it
  // first, where focusing it does nothing and Tab never wraps. Focusable, it keeps its place.
  <details
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    tabindex={props.isOnPage ? undefined : 0}
    onToggle={(event) => props.onToggle?.(event.currentTarget.open)}
    class='
      rounded-sm text-sm shrink-0
      focus-visible:ring-ring focus-visible:ring-2
      focus-visible:outline-none focus-visible:ring-inset
    '
  >
    <summary
      class='
        rounded-sm cursor-pointer text-muted-foreground
        focus-visible:ring-ring focus-visible:ring-2
        focus-visible:outline-none focus-visible:ring-inset
      '
    >
      {props.label}
    </summary>
    {props.children}
  </details>
);
