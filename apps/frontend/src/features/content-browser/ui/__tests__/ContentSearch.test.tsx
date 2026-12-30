import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it } from 'vitest';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';

import { ContentSearch } from '../ContentSearch';

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('ContentSearch', () => {
  it('should_keep_the_kind_of_content_in_lower_case_inside_the_placeholder', () => {
    dispose = render(
      () => (
        <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
          <ContentSearch contentType='mod' />
        </I18nProvider>
      ),
      document.body,
    );
    flush();

    expect(document.querySelector('input')!.placeholder).toBe('Search mods');
  });
});
