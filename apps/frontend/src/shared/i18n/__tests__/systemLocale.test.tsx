import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { I18nProvider } from '../I18nProvider';
import { useTranslation } from '../index';
import { LOCALE_RESOURCES, LOCALES } from '../locales';

const Probe = () => {
  const [{ t }] = useTranslation();
  return <p>{t('events.clearFinished')}</p>;
};

let dispose: (() => void) | undefined;

const shownFor = (language: string) => {
  vi.spyOn(navigator, 'language', 'get').mockReturnValue(language);
  dispose = render(
    () => (
      <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
        <Probe />
      </I18nProvider>
    ),
    document.body,
  );
  flush();

  return document.body.textContent;
};

afterEach(() => {
  dispose?.();
  dispose = undefined;
  localStorage.clear();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('system language', () => {
  it.each(['de-DE', 'uk', ''])(
    'speaks English when the system language is "%s"',
    (language) => {
      expect(shownFor(language)).toBe(LOCALE_RESOURCES.en.events.clearFinished);
    },
  );

  it('speaks Russian when the system language is a variant of it', () => {
    expect(shownFor('ru-RU')).toBe(LOCALE_RESOURCES.ru.events.clearFinished);
  });
});
