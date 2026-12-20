import { createEffect, type Accessor } from 'solid-js';

export const useProgressMenuShowActions = (
  payloadsCount: Accessor<number>,
  onZeroCount: () => void,
  onPrevWasZeroCount: () => void,
) => {
  createEffect(payloadsCount, (currCount, prevCount = 0) => {
    if (!currCount) {
      onZeroCount();
    } else if (prevCount === 0 && currCount) {
      onPrevWasZeroCount();
    }
  });
};
