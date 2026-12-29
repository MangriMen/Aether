import type { ComponentProps } from '@solidjs/web';

import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@solidjs/router', () => ({
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: '/', search: '' }),
}));
vi.mock('@/features/appearance', () => ({
  createMediaQuery: () => () => false,
}));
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
vi.mock('@/features/progress', () => ({
  ProgressMenuButton: (props: ComponentProps<'button'>) => {
    if (progressMenu.error) {
      throw progressMenu.error;
    }

    return <button aria-label='progress' {...props} />;
  },
}));
vi.mock('@/features/update', () => ({
  UpdateBanner: () => <button aria-label='update-banner' />,
  UpdateNotificationStyle: { Banner: 'banner' },
  useUpdateNotificationStyle: () => [() => 'banner'],
}));

import { buttonNames } from '@/test/dom';

import { SidebarProvider } from '../../sidebar/SidebarProvider';
import { AppTitleBar } from '../AppTitleBar';

let dispose: (() => void) | undefined;

const TitleBar = () => (
  <SidebarProvider>
    <AppTitleBar />
  </SidebarProvider>
);

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
  progressMenu.error = undefined;
});

/** Sidebar toggle, back, forward, update banner and the three window controls: all but the progress menu. */
const OWN_BUTTONS = [
  'common.close',
  'common.maximize',
  'common.minimize',
  'navigation.expandSidebar',
  'navigation.goBack',
  'navigation.goForward',
  'update-banner',
];

describe('AppTitleBar', () => {
  it('should_keep_the_rest_of_the_title_bar_when_the_progress_menu_fails', () => {
    progressMenu.error = new Error('no progress');
    const container = document.createElement('div');
    document.body.append(container);
    dispose = render(() => <TitleBar />, container);
    flush();

    expect(buttonNames(container).sort()).toEqual(OWN_BUTTONS);
    expect(logError).toHaveBeenCalledWith(progressMenu.error);
  });

  it('should_keep_presses_on_any_of_its_elements_from_closing_a_dialog', () => {
    const container = document.createElement('div');
    document.body.append(container);
    dispose = render(() => <TitleBar />, container);
    flush();

    expect(buttonNames(container).sort()).toEqual(
      [...OWN_BUTTONS, 'progress'].sort(),
    );

    const elements = [...container.querySelectorAll('*')];

    expect(
      elements.filter((el) => !el.closest('[data-ignore-outside-click]')),
    ).toEqual([]);
  });
});
