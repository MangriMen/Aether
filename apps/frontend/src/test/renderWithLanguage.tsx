import type { JSX } from '@solidjs/web';

import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { onTestFinished } from 'vitest';

import {
  I18nProvider,
  LOCALE_RESOURCES,
  LOCALES,
  useTranslation,
  type Locale,
} from '@/shared/i18n';

/**
 * Shows `ui` in English under the real dictionaries, for a test of what is on the screen when
 * the language changes. The test removes it and forgets the stored language when it ends.
 */
export const renderWithLanguage = (ui: () => JSX.Element) => {
  let setLocale!: (locale: Locale) => void;

  const Switch = () => {
    [, { setLocale }] = useTranslation();
    return null;
  };

  const host = document.createElement('div');
  document.body.append(host);

  const dispose = render(
    () => (
      <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
        <Switch />
        {ui()}
      </I18nProvider>
    ),
    host,
  );

  onTestFinished(() => {
    dispose();
    host.remove();
    localStorage.clear();
  });

  const switchTo = (locale: Locale) => {
    setLocale(locale);
    flush();
  };

  // The system's language is what a new profile starts with.
  switchTo(LOCALES.En);

  return { host, switchTo };
};
