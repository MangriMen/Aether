import { createRouter, memoryHistory, useNavigate } from '@solidjs/router';
import { render } from '@solidjs/web';
import { createMemo, createSignal, untrack } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';

vi.mock('@/features/account', () => ({
  CreateOfflineAccountDialog: () => null,
}));
vi.mock('@/features/instance-create', () => ({
  CreateInstanceDialog: () => null,
}));
// A test sets `data` to make the sidebar wait on it.
const sidebar = vi.hoisted(() => ({
  data: undefined as Promise<string> | undefined,
}));

vi.mock('../../sidebar/AppSidebar', () => ({
  AppSidebar: () => {
    const value = createMemo(() => sidebar.data ?? '');
    return <nav data-testid='sidebar'>{value()}</nav>;
  },
}));

import { PAGE_FALLBACK_DELAY_MS } from '../DelayedPageFallback';
import { MainLayout } from '../MainLayout';

let dispose: (() => void) | undefined;

const renderLayout = (Router: ReturnType<typeof createRouter>) => {
  const container = document.createElement('div');
  document.body.append(container);

  dispose = render(
    () => (
      <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
        <Router>{(props) => <MainLayout>{props.children}</MainLayout>}</Router>
      </I18nProvider>
    ),
    container,
  );

  return container;
};

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.useRealTimers();
  sidebar.data = undefined;
});

describe('MainLayout', () => {
  it('should render the page while the sidebar waits on data', async () => {
    let resolveData!: (value: string) => void;
    sidebar.data = new Promise<string>((resolve) => {
      resolveData = resolve;
    });

    const Router = createRouter({
      history: memoryHistory('/'),
      routes: [
        { path: '/', component: () => <div data-testid='page'>ok</div> },
      ],
    });

    const container = renderLayout(Router);
    await Promise.resolve();

    expect(container.querySelector('[data-testid="page"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="sidebar"]')).toBeNull();

    resolveData('loaded');

    await vi.waitFor(() =>
      expect(
        container.querySelector('[data-testid="sidebar"]')?.textContent,
      ).toBe('loaded'),
    );
    expect(container.querySelector('[data-testid="page"]')).not.toBeNull();
  });

  it('should keep the sidebar when a page throws and recover on reset', async () => {
    const [broken, setBroken] = createSignal(true);

    const Page = () => {
      // Read once on purpose: the reset is what renders the page again.
      if (untrack(broken)) {
        throw new Error('boom');
      }

      return <div data-testid='page'>ok</div>;
    };

    const Router = createRouter({
      history: memoryHistory('/'),
      routes: [{ path: '/', component: Page }],
    });

    vi.spyOn(console, 'error').mockImplementation(() => {});
    const container = renderLayout(Router);
    await Promise.resolve();

    expect(container.querySelector('[data-testid="sidebar"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="page"]')).toBeNull();
    expect(container.querySelector('button')).not.toBeNull();

    setBroken(false);
    container.querySelector('button')?.click();
    await Promise.resolve();

    expect(container.querySelector('[data-testid="page"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="sidebar"]')).not.toBeNull();
  });

  it('should go home on reset when a page other than home throws', async () => {
    const Router = createRouter({
      history: memoryHistory('/broken'),
      routes: [
        { path: '/', component: () => <div data-testid='home'>ok</div> },
        {
          path: '/broken',
          component: () => {
            throw new Error('boom');
          },
        },
      ],
    });

    vi.spyOn(console, 'error').mockImplementation(() => {});
    const container = renderLayout(Router);
    await Promise.resolve();

    expect(container.querySelector('[data-testid="home"]')).toBeNull();
    expect(container.querySelector('button')).not.toBeNull();

    container.querySelector('button')?.click();

    await vi.waitFor(() =>
      expect(container.querySelector('[data-testid="home"]')).not.toBeNull(),
    );
    expect(container.querySelector('[data-testid="sidebar"]')).not.toBeNull();
  });

  it('should show the page fallback on navigating to a page still loading', async () => {
    vi.useFakeTimers();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    let resolveData!: (value: string) => void;
    const data = new Promise<string>((resolve) => {
      resolveData = resolve;
    });

    const SlowPage = () => {
      const value = createMemo(() => data);
      return <div data-testid='slow'>{value()}</div>;
    };

    const Router = createRouter({
      history: memoryHistory('/'),
      routes: [
        {
          path: '/',
          component: () => {
            const navigate = useNavigate();
            return (
              <button data-testid='home' onClick={() => navigate('/slow')}>
                slow
              </button>
            );
          },
        },
        { path: '/slow', component: SlowPage },
      ],
    });

    const container = renderLayout(Router);
    await vi.advanceTimersByTimeAsync(0);

    container.querySelector<HTMLButtonElement>('[data-testid="home"]')?.click();
    await vi.advanceTimersByTimeAsync(0);

    // The old page is gone at once; the spinner waits out the delay.
    expect(container.querySelector('[data-testid="home"]')).toBeNull();
    expect(container.querySelector('[role="status"]')).toBeNull();
    expect(container.querySelector('[data-testid="sidebar"]')).not.toBeNull();

    await vi.advanceTimersByTimeAsync(PAGE_FALLBACK_DELAY_MS);

    expect(container.querySelector('[role="status"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="sidebar"]')).not.toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('/slow'));

    resolveData('loaded');
    await vi.advanceTimersByTimeAsync(0);

    expect(container.querySelector('[data-testid="slow"]')?.textContent).toBe(
      'loaded',
    );
    expect(container.querySelector('[role="status"]')).toBeNull();
  });
});
