import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it } from 'vitest';

import {
  I18nProvider,
  LOCALE_RESOURCES,
  LOCALES,
  useTranslation,
  type Locale,
} from '@/shared/i18n';

import { InlineError } from '../InlineError';

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
  localStorage.clear();
});

describe('InlineError and the language', () => {
  it('should_change_the_duration_together_with_the_message', () => {
    let setLocale!: (locale: Locale) => void;

    const Switch = () => {
      [, { setLocale }] = useTranslation();
      return null;
    };

    const error = {
      type: 'java',
      payload: {
        code: 'PROPERTIES_TIMEOUT',
        payload: { path: '/jre/bin/java', seconds: 15 },
      },
    };

    dispose = render(
      () => (
        <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
          <Switch />
          <InlineError error={error} fallback='fallback text' />
        </I18nProvider>
      ),
      document.body,
    );
    setLocale(LOCALES.En);
    flush();
    expect(document.body.textContent).toContain('15 seconds');

    setLocale(LOCALES.Ru);
    flush();

    expect(document.body.textContent).toContain('15 секунд');
    expect(document.body.textContent).not.toContain('seconds');
  });
});
