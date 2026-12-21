import { render } from '@solidjs/web';
import { QueryClient, QueryClientProvider } from '@tanstack/solid-query';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { UI_FONTS } from '@/features/appearance';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';
import { useQuery } from '@/shared/query';

import { UiFontEntry } from '../UiFontEntry';

vi.mock('@/features/appearance', async (importOriginal) => {
  const original = await importOriginal<Record<string, unknown>>();
  const fonts = original.UI_FONTS as typeof UI_FONTS;

  return {
    ...original,
    useThemeContext: () => [
      { uiFont: fonts.System, customFontFamily: '' },
      { setUiFont: vi.fn(), setCustomFontFamily: vi.fn() },
    ],
  };
});

// The installed fonts never arrive: the list stays loading for the whole test.
vi.mock('@/features/settings', () => ({
  useSystemFonts: () =>
    useQuery(() => ({
      queryKey: ['systemFonts'],
      queryFn: () => new Promise<string[]>(() => {}),
    })),
}));

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('UiFontEntry', () => {
  it('should_render_the_built_in_choice_when_the_installed_fonts_are_still_loading', () => {
    const queryClient = new QueryClient();

    dispose = render(
      () => (
        <QueryClientProvider client={queryClient}>
          <I18nProvider
            resources={LOCALE_RESOURCES}
            fallbackLocale={LOCALES.En}
          >
            <UiFontEntry />
          </I18nProvider>
        </QueryClientProvider>
      ),
      document.body,
    );
    flush();

    expect(document.querySelector('input')?.value).toBe('System');
  });
});
