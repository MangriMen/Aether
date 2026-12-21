import { flush } from 'solid-js';
import { expect, vi } from 'vitest';

// Waits for the check to pass, applying the pending updates before each try.
export const waitUntil = (check: () => void) =>
  vi.waitFor(() => {
    flush();
    check();
  });

export const waitForText = (container: HTMLElement, text: string) =>
  waitUntil(() => expect(container.textContent).toContain(text));
