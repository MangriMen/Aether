import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CONTENT_TYPES } from '@/features/content';
import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';

import { ContentBrowser } from '../ContentBrowser';

vi.mock('@/features/content', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useContentContext: () => [
    { filters: undefined, instanceId: undefined },
    { setFilters: vi.fn() },
  ],
  useSearchContent: () => ({
    isSuccess: false,
    isRefetchError: false,
    isEnabled: false,
    isFetching: false,
    data: undefined,
  }),
}));

vi.mock('@/features/settings', () => ({
  SettingsTab: { Plugins: 'plugins' },
  useSettingsSearchParams: () => ({ open: vi.fn() }),
}));

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('ContentBrowser', () => {
  it('should_offer_every_content_type_when_the_types_are_given_as_undefined', () => {
    dispose = render(
      () => (
        <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
          <ContentBrowser providers={[]} types={undefined} />
        </I18nProvider>
      ),
      document.body,
    );
    flush();

    expect(document.querySelectorAll('[role=tab]')).toHaveLength(
      CONTENT_TYPES.length,
    );
  });
});
