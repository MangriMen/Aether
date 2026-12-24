import type { JSX } from '@solidjs/web';

import { render } from '@solidjs/web';
import { createMemo, createSignal, flush, onCleanup } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type * as SharedLog from '@/shared/log';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';
import { Dialog, DialogContent, DialogTitle } from '@/shared/ui-kit';

vi.mock('@/features/appearance', () => ({
  setFallbackAttributes: () => {},
}));
const { showWindow, wasWindowShown, reloadApp, logError } = vi.hoisted(() => ({
  showWindow: vi.fn(() => Promise.resolve()),
  wasWindowShown: vi.fn(() => false),
  reloadApp: vi.fn(),
  logError: vi.fn(),
}));
vi.mock('@/platform/window', () => ({
  showWindow,
  wasWindowShown,
  reloadApp,
}));
vi.mock('@/shared/log', async (importOriginal) => ({
  ...(await importOriginal<typeof SharedLog>()),
  logError,
}));
vi.mock('../../titlebar/BaseTitleBar', () => ({ BaseTitleBar: () => null }));
vi.mock('../AppLayout', () => ({
  AppLayout: (props: { children?: unknown }) => <>{props.children}</>,
}));

import { RootErrorBoundary } from '../RootErrorBoundary';

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
  vi.clearAllMocks();
  vi.useRealTimers();
});

// A launcher error is a plain object, not an `Error`.
const launcherError = {
  type: 'application',
  payload: {
    code: 'INTERNAL',
    payload: { cause: { type: 'unknown', details: 'raw failure text' } },
  },
};

const Broken = (): never => {
  // oxlint-disable-next-line typescript/only-throw-error
  throw launcherError;
};

const mount = async (app: () => JSX.Element) => {
  const container = document.createElement('div');
  document.body.append(container);

  dispose = render(
    () => (
      <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
        <RootErrorBoundary>{app()}</RootErrorBoundary>
      </I18nProvider>
    ),
    container,
  );
  flush();
  // The boundary takes the app down in a microtask.
  await Promise.resolve();
  flush();

  return container;
};

const mountBroken = () => mount(() => <Broken />);

describe('RootErrorBoundary', () => {
  it('should_show_the_hidden_window_and_log_when_that_fails', async () => {
    vi.useFakeTimers();
    const failure = new Error('no window');
    showWindow.mockRejectedValueOnce(failure);

    await mountBroken();
    expect(showWindow).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2000);

    expect(showWindow).toHaveBeenCalled();
    expect(logError).toHaveBeenCalledWith(failure);
  });

  it('should_leave_a_window_already_shown_as_it_is', async () => {
    vi.useFakeTimers();
    wasWindowShown.mockReturnValueOnce(true);

    await mountBroken();
    await vi.advanceTimersByTimeAsync(2000);

    expect(showWindow).not.toHaveBeenCalled();
  });

  it('should_translate_a_launcher_error_and_show_its_details', async () => {
    const container = await mountBroken();

    expect(container.textContent).not.toContain('"payload"');
    expect(container.textContent).toContain('raw failure text');
  });

  it('should_reload_the_app_on_request', async () => {
    const container = await mountBroken();

    const reload = [...container.querySelectorAll('button')].find(
      (button) => button.textContent === 'Reload',
    );
    reload?.click();

    expect(reloadApp).toHaveBeenCalledOnce();
  });

  it('should_take_down_the_app_with_its_open_dialog_when_it_fails_later', async () => {
    const cleanup = vi.fn();
    const [isBroken, setIsBroken] = createSignal(false);

    const App = () => {
      onCleanup(cleanup);
      const text = createMemo(() => {
        if (isBroken()) {
          throw new Error('later failure');
        }

        return 'running';
      });

      return (
        <div>
          {text()}
          <Dialog open>
            <DialogContent>
              <DialogTitle>modal</DialogTitle>
            </DialogContent>
          </Dialog>
        </div>
      );
    };

    const container = await mount(() => <App />);
    await vi.waitFor(() => {
      expect(document.body.style.pointerEvents).toBe('none');
    });

    setIsBroken(true);
    flush();

    await vi.waitFor(() => {
      expect(document.body.textContent).not.toContain('modal');
      expect(document.body.style.pointerEvents).not.toBe('none');
    });
    expect(cleanup).toHaveBeenCalled();
    expect(container.textContent).toContain('later failure');
  });
});
