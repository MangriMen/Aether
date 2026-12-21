import { render } from '@solidjs/web';
import { createRoot, flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

const shown = vi.hoisted(() => vi.fn());

vi.mock('../../api/updateQueries', () => ({
  useCheckUpdate: () => ({
    query: {},
    data: () => ({ version: '2.0.0', date: null, body: null }),
  }),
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

afterEach(() => {
  dispose?.();
  dispose = undefined;
  shown.mockClear();
  localStorage.clear();
});

describe('useUpdateSync', () => {
  it('should_show_the_waiting_update_when_the_toast_is_switched_on', () => {
    localStorage.setItem(
      UPDATE_NOTIFICATION_STYLE_KEY,
      JSON.stringify(UpdateNotificationStyle.Banner),
    );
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
    expect(style![0]()).toBe(UpdateNotificationStyle.Banner);
    expect(shown).not.toHaveBeenCalled();

    style![1](UpdateNotificationStyle.Toast);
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
