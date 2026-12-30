import { createSignal, type Accessor } from 'solid-js';

/**
 * What follows a press on the controls of a lock: the focus goes to the control that took the
 * pressed one's place, and the change is said aloud. A lock changed by going back does neither.
 */
export const useLockPress = (
  isLocked: Accessor<boolean>,
  onChange: (isLocked: boolean) => void,
) => {
  // The state the last press asked for.
  const [asked, setAsked] = createSignal<boolean>();
  let takesFocus = false;

  return {
    press: () => {
      const next = !isLocked();

      takesFocus = true;
      setAsked(next);
      onChange(next);
    },
    /** For the controls of both states. */
    setControl: (element: HTMLElement) => {
      if (!takesFocus) {
        return;
      }

      takesFocus = false;
      // Once it is on the page.
      setTimeout(() => element.focus());
    },
    /** The state the user has just asked for, while the lock is still in it. */
    said: () => (asked() === isLocked() ? asked() : undefined),
  };
};
