import { render } from '@solidjs/web';
import { flush, type Component } from 'solid-js';
import { afterEach, describe, expect, it } from 'vitest';

import {
  I18nProvider,
  LOCALE_RESOURCES,
  LOCALES,
  useTranslation,
  type Locale,
} from '@/shared/i18n';

import { createContentVersionsColumns } from '../createContentVersionsColumns';

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
  localStorage.clear();
});

describe('the publication date in the versions table', () => {
  it('should_follow_a_change_of_language_while_shown', () => {
    let setLocale!: (locale: Locale) => void;

    const Switch = () => {
      [, { setLocale }] = useTranslation();
      return null;
    };

    const column = createContentVersionsColumns().find(
      (c) => 'accessorKey' in c && c.accessorKey === 'datePublished',
    )!;
    const Cell = column.cell as Component<{ getValue: () => string }>;
    const published = new Date(Date.now() - 3 * 86_400_000).toISOString();

    dispose = render(
      () => (
        <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
          <Switch />
          <Cell getValue={() => published} />
        </I18nProvider>
      ),
      document.body,
    );
    setLocale(LOCALES.En);
    flush();
    expect(document.body.textContent).toBe('3 days ago');

    setLocale(LOCALES.Ru);
    flush();

    expect(document.body.textContent).toBe('3 дня назад');
  });
});
