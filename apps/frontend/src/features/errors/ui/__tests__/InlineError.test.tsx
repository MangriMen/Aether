import { render } from '@solidjs/web';
import { afterEach, describe, expect, it } from 'vitest';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';

import { InlineError } from '../InlineError';

let dispose: (() => void) | undefined;

const mount = (error: unknown) => {
  const container = document.createElement('div');
  document.body.append(container);

  dispose = render(
    () => (
      <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
        <InlineError error={error} fallback='fallback text' role='alert' />
      </I18nProvider>
    ),
    container,
  );

  return container;
};

const unknownCause = { type: 'unknown', details: 'raw failure text' };

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('InlineError', () => {
  it('should_say_the_fallback_for_a_foreign_error', () => {
    const container = mount(new Error('raw'));

    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'fallback text',
    );
    expect(container.textContent).not.toContain('Details');
  });

  it('should_open_the_details_of_an_internal_error', () => {
    const container = mount({
      type: 'application',
      payload: { code: 'INTERNAL', payload: { cause: unknownCause } },
    });

    expect(container.textContent).not.toContain('fallback text');
    expect(container.textContent).toContain('raw failure text');
  });

  it('should_fold_the_details_of_a_categorized_error', () => {
    const container = mount({
      type: 'instance',
      payload: { code: 'UNKNOWN_CASE', payload: { cause: unknownCause } },
    });

    expect(container.textContent).toContain('Details');
    expect(container.textContent).not.toContain('raw failure text');
  });
});
