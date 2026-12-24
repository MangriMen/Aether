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

import { TimePlayed } from '../TimePlayed';

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
  localStorage.clear();
});

describe('TimePlayed and the language', () => {
  it('should_follow_a_change_of_language_while_shown', () => {
    let setLocale!: (locale: Locale) => void;

    const Switch = () => {
      [, { setLocale }] = useTranslation();
      return null;
    };

    dispose = render(
      () => (
        <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
          <Switch />
          <TimePlayed lastPlayed='2026-01-05T12:00:00Z' timePlayed={305} />
        </I18nProvider>
      ),
      document.body,
    );
    setLocale(LOCALES.En);
    flush();
    expect(document.body.textContent).toContain('5 minutes');

    setLocale(LOCALES.Ru);
    flush();

    expect(document.body.textContent).toContain('5 минут');
    expect(document.body.textContent).not.toContain('minutes');
  });
});
