import { afterEach, describe, expect, it, vi } from 'vitest';

const IS_DEBUG_KEY = 'aether:debug';

const load = async () => {
  vi.resetModules();
  return import('../debug');
};

afterEach(() => {
  localStorage.clear();
});

describe('debug', () => {
  it('should_restore_the_value_stored_by_an_earlier_version', async () => {
    // `makePersisted` kept it as JSON.
    localStorage.setItem(IS_DEBUG_KEY, 'true');

    const { isDebug } = await load();

    expect(isDebug()).toBe(true);
  });

  it('should_be_off_and_store_the_toggle_when_nothing_is_stored', async () => {
    const { isDebug, setIsDebug } = await load();
    expect(isDebug()).toBe(false);

    expect(setIsDebug(true)).toBe(true);

    expect(isDebug()).toBe(true);
    expect(localStorage.getItem(IS_DEBUG_KEY)).toBe('true');
    expect((await load()).isDebug()).toBe(true);
  });
});
