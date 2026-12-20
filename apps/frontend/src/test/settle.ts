import { flush } from 'solid-js';

// Solid 2 applies signal writes on the next microtask; tests apply them at once to assert on them.
export const settle = (): void => {
  flush();
};
