import type { ComponentProps } from '@solidjs/web';

import { render } from '@solidjs/web';
import { flush, omit } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@solidjs/router', () => ({ useNavigate: () => vi.fn() }));
vi.mock('@tauri-apps/api/webviewWindow', () => ({
  getCurrentWebviewWindow: () => ({ minimize: vi.fn(), close: vi.fn() }),
}));
vi.mock('@/platform/window', () => ({
  toggleMaximize: vi.fn(),
  useIsWindowMaximized: () => () => false,
}));
vi.mock('@/shared/i18n', () => ({
  useTranslation: () => [{ t: (key: string) => key }],
}));
vi.mock('@/features/events', () => ({
  ProgressMenuButton: (
    props: ComponentProps<'button'> & { popoverComponent: unknown },
  ) => {
    const others = omit(props, 'popoverComponent');

    return <button {...others} />;
  },
  ProgressPopover: () => null,
}));
vi.mock('@/features/update', () => ({
  UpdateBanner: () => <button />,
  UpdateNotificationStyle: { Banner: 'banner' },
  useUpdateNotificationStyle: () => [() => 'banner'],
}));

import { AppTitleBar } from '../AppTitleBar';

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('AppTitleBar', () => {
  it('should_keep_presses_on_any_of_its_elements_from_closing_a_dialog', () => {
    const container = document.createElement('div');
    document.body.append(container);
    dispose = render(() => <AppTitleBar />, container);
    flush();

    // Back, forward, update banner, progress menu and the three window controls.
    expect(container.querySelectorAll('button')).toHaveLength(7);

    const elements = [...container.querySelectorAll('*')];

    expect(
      elements.filter((el) => !el.closest('[data-ignore-outside-click]')),
    ).toEqual([]);
  });
});
