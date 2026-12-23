import { onCleanup } from 'solid-js';

/**
 * Tells whether the current owner is disposed. For code that resumes after an `await` and must not
 * interrupt a user who has left by then.
 */
export const createIsDisposed = () => {
  let isDisposed = false;
  onCleanup(() => {
    isDisposed = true;
  });

  return () => isDisposed;
};
