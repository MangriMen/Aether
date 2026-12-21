import { createRoot, createSignal, flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import { showPrefersReducedMotionInfo } from '../showPrefersReducedMotionInfo';

// Showing a toast writes the toaster's reactive store, as Kobalte's does.
const [shownCount, setShownCount] = createRoot(() => createSignal(0));

const toast = vi.hoisted(() => ({ show: vi.fn() }));

vi.mock('@/shared/ui-kit', () => ({
  Button: () => null,
  showToast: toast.show,
  closeToast: vi.fn(),
}));
vi.mock('@/shared/i18n', () => ({
  useTranslation: () => [{ t: (key: string) => key }],
}));

describe('showPrefersReducedMotionInfo', () => {
  it('should_show_the_toast_when_showing_it_writes_reactive_state', () => {
    toast.show.mockImplementation(() => {
      setShownCount(shownCount() + 1);
      return 1;
    });

    showPrefersReducedMotionInfo(vi.fn(), null);
    flush();

    expect(shownCount()).toBe(1);
  });
});
