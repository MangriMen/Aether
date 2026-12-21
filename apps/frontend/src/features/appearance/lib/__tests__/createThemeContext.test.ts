import { createRoot } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ThemeContextValue } from '../../model/themeContext';

const log = vi.hoisted(() => ({ logError: vi.fn() }));

vi.mock('@/shared/log', () => log);
vi.mock('../useGlobalColorMode', () => ({
  useGlobalColorMode: () => ({
    colorMode: () => 'dark',
    setColorMode: vi.fn(),
  }),
}));
vi.mock('../useReducedMotionSync', () => ({ useReducedMotionSync: vi.fn() }));

import { settle } from '../../../../test/settle';
import { DEFAULT_THEME_CONTEXT_VALUE } from '../../model/themeConstants';
import { createThemeContext } from '../createThemeContext';

const KEY = 'theme-state-test';

let dispose: (() => void) | undefined;

const create = () =>
  createRoot((d) => {
    dispose = d;
    const [state] = createThemeContext(
      () => KEY,
      () => 'data-theme',
      () => 'data-disable-animations',
      () => '--transparency',
    );
    return state;
  });

const stored = () =>
  JSON.parse(localStorage.getItem(KEY) ?? 'null') as ThemeContextValue | null;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  localStorage.clear();
  log.logError.mockClear();
});

// Passes on Solid 1.9 too: an anchor for Solid 2, where the stored entry lands after a write in
// the provider's body would read the defaults.
describe('createThemeContext', () => {
  it('should_restore_an_entry_of_an_older_version_without_writing_the_defaults_over_it', async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        theme: 'aether-light',
        rawTheme: 'aether-light',
        lightTheme: 'aether-light',
        darkTheme: 'dark',
        transparencyEnabled: true,
        transparency: 0.5,
        // Damaged: a string where a boolean belongs.
        disableAnimations: 'yes',
        // No `uiFont`, `customFontFamily`, `isActualTransparent`, `prefersReducedMotion`: older.
      }),
    );

    const state = create();
    settle();

    const expected: ThemeContextValue = {
      ...DEFAULT_THEME_CONTEXT_VALUE,
      theme: 'aether-light',
      rawTheme: 'aether-light',
      lightTheme: 'aether-light',
      transparencyEnabled: true,
      transparency: 0.5,
    };

    expect({ ...state }).toEqual(expected);
    // The theme's start effect has written the entry back: migrated, not the defaults. The store
    // persists after the flush that follows that write.
    await vi.waitFor(() => expect(stored()).toEqual(expected));
  });

  it('should_start_from_the_defaults_when_the_entry_cannot_be_read', () => {
    localStorage.setItem(KEY, '{not json');

    const state = create();
    settle();

    expect({ ...state }).toEqual(DEFAULT_THEME_CONTEXT_VALUE);
    expect(log.logError).toHaveBeenCalledWith(
      'Failed to read the stored theme',
      expect.any(SyntaxError),
    );
  });
});
