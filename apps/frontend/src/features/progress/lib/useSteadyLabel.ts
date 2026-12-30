import { createMemo, createSignal, type Accessor } from 'solid-js';

/**
 * The name of a control with a number that runs in it. A screen reader reads the new name of a
 * focused control, so under focus the name stands still until `key`, the rest of it, changes.
 */
export const useSteadyLabel = (
  label: Accessor<string>,
  key: Accessor<string>,
) => {
  const [isFocused, setIsFocused] = createSignal(false);

  const spoken = createMemo<{ key: string; label: string }>((previous) => {
    const current = key();

    return isFocused() && previous?.key === current
      ? previous
      : { key: current, label: label() };
  });

  return { spokenLabel: () => spoken().label, setIsFocused };
};
