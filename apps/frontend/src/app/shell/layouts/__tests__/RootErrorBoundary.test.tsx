import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';

vi.mock('@/features/appearance', () => ({
  setFallbackAttributes: () => {},
}));
vi.mock('@/platform/window', () => ({
  showWindow: () => Promise.resolve(),
}));
vi.mock('@/shared/log', () => ({ logError: () => {} }));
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

describe('RootErrorBoundary', () => {
  it('should_translate_a_launcher_error_and_show_its_details', () => {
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

    expect(container.textContent).not.toContain('"payload"');
    expect(container.textContent).toContain('raw failure text');
  });
});
