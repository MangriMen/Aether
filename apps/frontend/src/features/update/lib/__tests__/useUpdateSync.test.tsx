import { render } from '@solidjs/web';
import { createRoot, createSignal, flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

const shown = vi.hoisted(() => vi.fn());
const check = vi.hoisted(() => ({
  data: undefined as
    | (() => { version: string; date: null; body: null })
    | undefined,
}));

vi.mock('../../api/updateQueries', () => ({
  useCheckUpdate: () => ({ query: {}, data: () => check.data!() }),
}));
vi.mock('../../ui/showUpdateAvailable', () => ({
  showUpdateAvailable: shown,
}));

import {
  UPDATE_NOTIFICATION_STYLE_KEY,
  UpdateNotificationStyle,
  useUpdateNotificationStyle,
  type UpdateNotificationStyleContextValue,
} from '../../model/updateNotificationStyle';
import { UpdateNotificationStyleProvider } from '../../ui/UpdateNotificationStyleProvider';
import { useUpdateSync } from '../useUpdateSync';

let dispose: (() => void) | undefined;

const [version, setVersion] = createRoot(() => createSignal('2.0.0'));
check.data = () => ({ version: version(), date: null, body: null });

afterEach(() => {
  dispose?.();
  dispose = undefined;
  shown.mockReset();
  localStorage.clear();
  setVersion('2.0.0');
});

const mountSync = () => {
  let style: UpdateNotificationStyleContextValue | undefined;

  const Probe = () => {
    style = useUpdateNotificationStyle();
    useUpdateSync();
    return null;
  };

  // Rendered for real: the provider creates its children only when mounted
  dispose = render(
    () => (
      <UpdateNotificationStyleProvider>
        <Probe />
      </UpdateNotificationStyleProvider>
    ),
    document.createElement('div'),
  );
  flush();

  return style!;
};

describe('useUpdateSync', () => {
  it('should_close_the_toast_when_the_banner_is_switched_on', () => {
    const close = vi.fn();
    shown.mockReturnValue(close);
    const style = mountSync();

    style[1](UpdateNotificationStyle.Banner);
    flush();

    expect(close).toHaveBeenCalledTimes(1);
    expect(shown).toHaveBeenCalledTimes(1);
  });

  it('should_replace_the_toast_when_a_newer_version_comes', () => {
    const close = vi.fn();
    shown.mockReturnValue(close);
    mountSync();

    setVersion('2.1.0');
    flush();

    expect(close).toHaveBeenCalledTimes(1);
    expect(shown).toHaveBeenLastCalledWith(
      expect.objectContaining({ version: '2.1.0' }),
      expect.anything(),
    );
  });

  it('should_show_the_waiting_update_when_the_toast_is_switched_on', () => {
    localStorage.setItem(
      UPDATE_NOTIFICATION_STYLE_KEY,
      JSON.stringify(UpdateNotificationStyle.Banner),
    );
    const style = mountSync();
    expect(style[0]()).toBe(UpdateNotificationStyle.Banner);
    expect(shown).not.toHaveBeenCalled();

    style[1](UpdateNotificationStyle.Toast);
    flush();

    expect(shown).toHaveBeenCalledTimes(1);
  });

  it('should_throw_without_the_notification_style_provider', () => {
    expect(() =>
      createRoot((d) => {
        dispose = d;
        useUpdateSync();
      }),
    ).toThrow('Missing UpdateNotificationStyleProvider');
  });
});
