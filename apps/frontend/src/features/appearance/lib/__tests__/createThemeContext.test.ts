import { createRoot, createSignal } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ThemeContextValue } from '../../model/themeContext';

const log = vi.hoisted(() => ({ logError: vi.fn() }));

// The color mode of the system; a test that changes it puts a signal here.
const system = vi.hoisted(() => ({
  colorMode: (): 'light' | 'dark' => 'dark',
}));

vi.mock('@/shared/log', () => log);
vi.mock('../useGlobalColorMode', () => ({
  useGlobalColorMode: () => ({
    colorMode: () => system.colorMode(),
    setColorMode: vi.fn(),
  }),
}));
vi.mock('../useReducedMotionSync', () => ({ useReducedMotionSync: vi.fn() }));

import { settle } from '@/test/settle';

import { markPageFlight } from '../../model/pageFlightMark';
import {
  DEFAULT_THEME_CONTEXT_VALUE,
  THEME_STATE_LS_KEY,
} from '../../model/themeConstants';
import { createThemeContext } from '../createThemeContext';

let dispose: (() => void) | undefined;

const create = () =>
  createRoot((d) => {
    dispose = d;
    const [state] = createThemeContext();
    return state;
  });

const stored = () =>
  JSON.parse(
    localStorage.getItem(THEME_STATE_LS_KEY) ?? 'null',
  ) as ThemeContextValue | null;

const storeFlightsOn = () =>
  localStorage.setItem(
    THEME_STATE_LS_KEY,
    JSON.stringify({ ...DEFAULT_THEME_CONTEXT_VALUE, pageFlights: true }),
  );

afterEach(() => {
  dispose?.();
  dispose = undefined;
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.removeAttribute('style');
  log.logError.mockClear();
  system.colorMode = () => 'dark';
  vi.useRealTimers();
});

// Passes on Solid 1.9 too: an anchor for Solid 2, where the stored entry lands after a write in
// the provider's body would read the defaults.
describe('createThemeContext', () => {
  it('should_restore_an_entry_of_an_older_version_without_writing_the_defaults_over_it', async () => {
    localStorage.setItem(
      THEME_STATE_LS_KEY,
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
      transparency: 0.5,
    };

    expect({ ...state }).toEqual(expected);
    // The theme's start effect has written the entry back: migrated, not the defaults. The store
    // persists after the flush that follows that write.
    await vi.waitFor(() => expect(stored()).toEqual(expected));
  });

  it('should_apply_the_first_system_change_at_once_and_the_last_of_a_burst_later', () => {
    vi.useFakeTimers();
    localStorage.setItem(
      THEME_STATE_LS_KEY,
      JSON.stringify({ ...DEFAULT_THEME_CONTEXT_VALUE, rawTheme: 'system' }),
    );

    const [colorMode, setColorMode] = createSignal<'light' | 'dark'>('dark');
    system.colorMode = colorMode;

    const changeSystem = (mode: 'light' | 'dark') => {
      setColorMode(mode);
      settle();
    };

    const state = create();
    settle();
    vi.advanceTimersByTime(1000);
    settle();

    changeSystem('light');
    expect(state.theme).toBe('light');

    vi.advanceTimersByTime(50);
    changeSystem('dark');
    expect(state.theme).toBe('light');

    vi.advanceTimersByTime(200);
    settle();
    expect(state.theme).toBe('dark');
  });

  it('should_write_the_chosen_theme_transparency_and_font_to_the_document', () => {
    const root = document.documentElement;
    const transparency = () => root.style.getPropertyValue('--transparency');
    const font = () => root.style.getPropertyValue('--font-sans');
    const [, actions] = createRoot((d) => {
      dispose = d;
      return createThemeContext();
    });
    settle();

    actions.setTheme('aether-light');
    actions.setTransparency(0.5);
    actions.setUiFont('custom');
    actions.setCustomFontFamily('Comic Neue');
    settle();

    expect(root.getAttribute('data-theme')).toBe('aether-light');
    expect(font()).toMatch(/^'Comic Neue', /);
    // An opaque window ignores the chosen transparency.
    expect(transparency()).toBe('1');

    actions.setIsActualTransparent(true);
    settle();
    expect(transparency()).toBe('0.5');

    actions.setUiFont('system');
    settle();
    expect(font()).toBe('');
  });

  it('should_turn_the_page_flights_off_for_good_when_the_last_run_left_one_unfinished', () => {
    storeFlightsOn();
    markPageFlight();

    const state = create();
    settle();

    expect(state.pageFlights).toBe(false);
    expect(state.isPageFlightsStopped).toBe(true);
    expect(stored()).toMatchObject({
      pageFlights: false,
      isPageFlightsStopped: true,
    });

    // The next start: the mark is gone, and the note stays until the flights are turned on.
    dispose!();
    const [again, actions] = createRoot((d) => {
      dispose = d;
      return createThemeContext();
    });
    settle();
    expect(again.isPageFlightsStopped).toBe(true);

    actions.setPageFlights(true);
    settle();
    expect(again.pageFlights).toBe(true);
    expect(again.isPageFlightsStopped).toBe(false);
  });

  it('should_keep_the_page_flights_on_when_no_flight_was_left_unfinished', () => {
    storeFlightsOn();

    const state = create();
    settle();

    expect(state.pageFlights).toBe(true);
    expect(state.isPageFlightsStopped).toBe(false);
  });

  it('should_start_from_the_defaults_when_the_entry_cannot_be_read', () => {
    localStorage.setItem(THEME_STATE_LS_KEY, '{not json');

    const state = create();
    settle();

    expect({ ...state }).toEqual(DEFAULT_THEME_CONTEXT_VALUE);
    expect(log.logError).toHaveBeenCalledWith(
      'Failed to read the stored theme',
      expect.any(SyntaxError),
    );
  });
});
