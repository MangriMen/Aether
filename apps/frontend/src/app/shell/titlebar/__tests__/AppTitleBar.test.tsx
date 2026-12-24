import type { ComponentProps } from '@solidjs/web';

import { render } from '@solidjs/web';
import { flush, omit } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@solidjs/router', () => ({ useNavigate: () => vi.fn() }));
vi.mock('@/platform/window', () => ({
  minimizeWindow: vi.fn(),
  toggleMaximize: vi.fn(),
  closeWindow: vi.fn(),
  useIsWindowMaximized: () => () => false,
}));
vi.mock('@/shared/i18n', () => ({
  useTranslation: () => [{ t: (key: string) => key }],
}));
const { progressMenu, logError } = vi.hoisted(() => ({
  progressMenu: { error: undefined as Error | undefined },
  logError: vi.fn(),
}));
vi.mock('@/shared/log', () => ({ logError }));
vi.mock('@/features/events', () => ({
  ProgressMenuButton: (
    props: ComponentProps<'button'> & { popoverComponent: unknown },
  ) => {
    if (progressMenu.error) {
      throw progressMenu.error;
    }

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
  progressMenu.error = undefined;
});

describe('AppTitleBar', () => {
  it('should_keep_the_rest_of_the_title_bar_when_the_progress_menu_fails', () => {
    progressMenu.error = new Error('no progress');
    const container = document.createElement('div');
    document.body.append(container);
    dispose = render(() => <AppTitleBar />, container);
    flush();

    expect(container.querySelectorAll('button')).toHaveLength(6);
    expect(logError).toHaveBeenCalledWith(progressMenu.error);
  });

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
