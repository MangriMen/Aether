import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';

vi.mock('@/features/appearance', () => ({
  setFallbackAttributes: () => {},
}));
const { showWindow, logError } = vi.hoisted(() => ({
  showWindow: vi.fn(() => Promise.resolve()),
  logError: vi.fn(),
}));
vi.mock('@/platform/window', () => ({ showWindow }));
vi.mock('@/shared/log', () => ({ logError }));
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

const Broken = (): never => {
  // A launcher error is a plain object, not an `Error`.
  // oxlint-disable-next-line typescript/only-throw-error
  throw {
    type: 'application',
    payload: {
      code: 'INTERNAL',
      payload: { cause: { type: 'unknown', details: 'raw failure text' } },
    },
  };
};

const mountBroken = () => {
  const container = document.createElement('div');
  document.body.append(container);

  dispose = render(
    () => (
      <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
        <RootErrorBoundary>
          <Broken />
        </RootErrorBoundary>
      </I18nProvider>
    ),
    container,
  );
  flush();

  return container;
};

describe('RootErrorBoundary', () => {
  it('should_show_the_hidden_window_and_log_when_that_fails', async () => {
    vi.useFakeTimers();
    const failure = new Error('no window');
    showWindow.mockRejectedValueOnce(failure);

    mountBroken();
    expect(showWindow).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2000);

    expect(showWindow).toHaveBeenCalled();
    expect(logError).toHaveBeenCalledWith(failure);
  });

  it('should_translate_a_launcher_error_and_show_its_details', () => {
    const container = mountBroken();

    expect(container.textContent).not.toContain('"payload"');
    expect(container.textContent).toContain('raw failure text');
  });
});
