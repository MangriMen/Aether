import { flush } from 'solid-js';
import { expect, vi } from 'vitest';

// Waits for the check to pass, applying the pending updates before each try.
export const waitUntil = (check: () => void, options?: { timeout: number }) =>
  vi.waitFor(() => {
    flush();
    check();
  }, options);

// A mutation calls its function a few microtasks after `mutate`: wait this long
// before asserting that it was not called.
export const letMutationsRun = () =>
  new Promise((resolve) => setTimeout(resolve));

export const waitForText = (container: HTMLElement, text: string) =>
  waitUntil(() => expect(container.textContent).toContain(text));
