import { createEffect, type Accessor } from 'solid-js';

export const useProgressMenuShowActions = (
  payloadsCount: Accessor<number>,
  onZeroCount: () => void,
  onPrevWasZeroCount: () => void,
) => {
  // The first run has no previous count (`null`): it counts as zero.
  createEffect(payloadsCount, (currCount, prevCount) => {
    if (!currCount) {
      onZeroCount();
    } else if (!prevCount) {
      onPrevWasZeroCount();
    }
  });
};
