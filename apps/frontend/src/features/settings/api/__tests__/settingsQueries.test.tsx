import { render } from '@solidjs/web';
import { QueryClient, QueryClientProvider } from '@tanstack/solid-query';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';

const mocks = vi.hoisted(() => ({
  edit: vi.fn(),
  showError: vi.fn(),
}));

vi.mock('@/platform/ipc', () => ({
  settingsCommands: { edit: mocks.edit },
}));
vi.mock('@/features/errors', () => ({ showError: mocks.showError }));

import { useEditSettings } from '../settingsQueries';
import { settingsKeys } from '../settingsQueryKeys';

const disposers: (() => void)[] = [];

const mountHook = () => {
  const queryClient = new QueryClient();
  let mutation!: ReturnType<typeof useEditSettings>;

  const container = document.createElement('div');
  document.body.append(container);
  disposers.push(
    render(
      () => (
        <QueryClientProvider client={queryClient}>
          <I18nProvider
            resources={LOCALE_RESOURCES}
            fallbackLocale={LOCALES.En}
          >
            {(() => {
              mutation = useEditSettings();
              return null;
            })()}
          </I18nProvider>
        </QueryClientProvider>
      ),
      container,
    ),
  );

  return { mutation, queryClient };
};

const edit = {
  platformProvider: { platform: 'curseforge', providerId: null },
};

afterEach(() => {
  disposers.splice(0).forEach((dispose) => dispose());
  document.body.innerHTML = '';
  vi.clearAllMocks();
});

describe('useEditSettings', () => {
  it('should_cache_the_settings_the_edit_answered_with', async () => {
    const settings = { maxConcurrentDownloads: '3', platformProviders: {} };
    mocks.edit.mockResolvedValue(settings);
    const { mutation, queryClient } = mountHook();

    await mutation.mutate(edit);

    expect(queryClient.getQueryData(settingsKeys.get())).toEqual(settings);
  });

  it('should_show_a_failed_edit_once', async () => {
    const err = new Error('disk full');
    mocks.edit.mockRejectedValue(err);
    const { mutation } = mountHook();

    await mutation.mutate(edit).catch(() => {});

    expect(mocks.showError).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ err }),
    );
  });
});
