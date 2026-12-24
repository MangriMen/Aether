import { getOwner, onCleanup } from 'solid-js';

export type ScheduleCallback = <Args extends unknown[]>(
  callback: (...args: Args) => void,
  wait?: number,
) => Scheduled<Args>;
interface Scheduled<Args extends unknown[]> {
  (...args: Args): void;
  clear: VoidFunction;
  callAndClear: VoidFunction;
}

/**
 * Calls the callback with the last arguments once `wait` passes without a call. `clear` forgets
 * the pending call, `callAndClear` makes it at once. Under an owner, disposal clears.
 */
export const debounce: ScheduleCallback = (callback, wait) => {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  let pending: (() => void) | undefined;

  const clear = () => {
    clearTimeout(timeoutId);
    pending = undefined;
  };

  const callAndClear = () => {
    const call = pending;
    clear();
    call?.();
  };

  if (getOwner()) {
    onCleanup(clear);
  }

  const debounced: typeof callback = (...args) => {
    clear();
    pending = () => callback(...args);
    timeoutId = setTimeout(callAndClear, wait);
  };

  return Object.assign(debounced, { clear, callAndClear });
};
