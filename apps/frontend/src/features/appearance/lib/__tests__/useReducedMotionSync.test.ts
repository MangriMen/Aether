import { createRoot, flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ThemeContextValue } from '../../model/themeContext';

const showInfo = vi.hoisted(() => vi.fn());

vi.mock('../useGlobalColorMode', () => ({
  useGlobalColorMode: () => ({
    colorMode: () => 'dark',
    setColorMode: vi.fn(),
  }),
}));
vi.mock('../../ui/showPrefersReducedMotionInfo', () => ({
  showPrefersReducedMotionInfo: showInfo,
}));

import { createThemeContext } from '../createThemeContext';

const KEY = 'theme-state-test';

let dispose: (() => void) | undefined;
let listeners: ((event: MediaQueryListEvent) => void)[] = [];

const stubSystemPreference = (matches: boolean) =>
  vi.stubGlobal('matchMedia', () => ({
    matches,
    addEventListener: (
      _: string,
      listener: (event: MediaQueryListEvent) => void,
    ) => listeners.push(listener),
    removeEventListener: vi.fn(),
  }));

const changeSystemPreference = (matches: boolean) => {
  listeners.forEach((listener) => listener({ matches } as MediaQueryListEvent));
  flush();
};

/** Starts the theme with what the last run stored, under a system that asks for `system`. */
const start = (system: boolean, stored?: Partial<ThemeContextValue>) => {
  stubSystemPreference(system);

  if (stored) {
    localStorage.setItem(KEY, JSON.stringify(stored));
  }

  const state = createRoot((d) => {
    dispose = d;

    return createThemeContext(
      () => KEY,
      () => 'data-theme',
      () => 'data-disable-animations',
      () => '--transparency',
    )[0];
  });

  flush();

  return state;
};

beforeEach(() => {
  listeners = [];
  showInfo.mockClear();
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('useReducedMotionSync', () => {
  it('should_keep_animations_disabled_when_the_system_never_asked_for_less_motion', () => {
    const state = start(false, {
      disableAnimations: true,
      prefersReducedMotion: false,
    });

    expect(state.disableAnimations).toBe(true);
  });

  it('should_keep_animations_enabled_when_the_user_enabled_them_against_the_system', () => {
    const state = start(true, {
      disableAnimations: false,
      prefersReducedMotion: true,
    });

    expect(state.disableAnimations).toBe(false);
    expect(showInfo).not.toHaveBeenCalled();
  });

  it('should_disable_animations_when_the_system_asks_for_less_motion_since_the_last_run', () => {
    const state = start(true, {
      disableAnimations: false,
      prefersReducedMotion: false,
    });

    expect(state.disableAnimations).toBe(true);
    expect(state.prefersReducedMotion).toBe(true);
    expect(showInfo).toHaveBeenCalledOnce();
  });

  it('should_tell_on_every_start_when_animations_stay_disabled_with_the_system', () => {
    start(true, { disableAnimations: true, prefersReducedMotion: true });

    expect(showInfo).toHaveBeenCalledOnce();
  });

  it('should_follow_the_system_when_its_preference_changes_while_running', () => {
    const state = start(false);

    changeSystemPreference(true);
    expect(state.disableAnimations).toBe(true);
    expect(showInfo).toHaveBeenCalledOnce();

    changeSystemPreference(false);
    expect(state.disableAnimations).toBe(false);
    expect(state.prefersReducedMotion).toBe(false);
  });
});
