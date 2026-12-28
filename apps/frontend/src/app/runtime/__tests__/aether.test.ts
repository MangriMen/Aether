import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { isDebug, setIsDebug } from '@/shared/log';

import { exposeWindowMethods } from '../aether';

describe('exposeWindowMethods', () => {
  it('should_switch_debug_mode_and_say_so_when_toggled_from_the_console', () => {
    const wasDebug = isDebug();
    const printed = vi.spyOn(console, 'debug').mockImplementation(() => {});
    onTestFinished(() => {
      setIsDebug(wasDebug);
      printed.mockRestore();
    });
    setIsDebug(false);
    exposeWindowMethods();

    window._AETHER_.toggleDebug();

    expect(isDebug()).toBe(true);
    expect(printed).toHaveBeenLastCalledWith('Debug enabled');

    window._AETHER_.toggleDebug();

    expect(isDebug()).toBe(false);
    expect(printed).toHaveBeenLastCalledWith('Debug disabled');
  });
});
