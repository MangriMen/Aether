import { createRoot, createStore, flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  setIsActualTransparent: vi.fn(),
  setTransparencyEnabled: vi.fn(),
}));

type Settings = {
  isSuccess: boolean;
  isRefetchError: boolean;
  data: { isActualTransparent: boolean; transparent: boolean } | undefined;
};

const [settings, setSettings] = createRoot(() =>
  createStore<Settings>({
    isSuccess: false,
    isRefetchError: false,
    data: undefined,
  }),
);

vi.mock('@/features/settings', () => ({ useAppSettings: () => settings }));
vi.mock('../../model/themeContext', () => ({
  useThemeContext: () => [{}, mocks],
}));

import { useTransparencyUpdateListener } from '../useTransparencyUpdateListener';

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  setSettings((draft) => {
    draft.isSuccess = false;
    draft.isRefetchError = false;
    draft.data = undefined;
  });
  vi.clearAllMocks();
});

describe('useTransparencyUpdateListener', () => {
  it('should_keep_the_stored_transparency_until_the_settings_load', () => {
    createRoot((d) => {
      dispose = d;
      useTransparencyUpdateListener();
    });

    expect(mocks.setIsActualTransparent).not.toHaveBeenCalled();
    expect(mocks.setTransparencyEnabled).not.toHaveBeenCalled();

    setSettings((draft) => {
      draft.isSuccess = true;
      draft.data = { isActualTransparent: true, transparent: false };
    });
    flush();

    expect(mocks.setIsActualTransparent).toHaveBeenCalledWith(true);
    expect(mocks.setTransparencyEnabled).toHaveBeenCalledWith(false);
  });
});
