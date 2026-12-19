import { QueryClient, QueryClientProvider } from '@tanstack/solid-query';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';

const mocks = vi.hoisted(() => ({
  editAppSettings: vi.fn(),
  showError: vi.fn(),
  logError: vi.fn(),
}));

vi.mock('@/platform/ipc', () => ({
  settingsCommands: { editAppSettings: mocks.editAppSettings },
}));
vi.mock('@/features/errors', () => ({ showError: mocks.showError }));
vi.mock('@/shared/log', () => ({ logError: mocks.logError }));

import { useEditAppSettings } from '../appSettingsQueries';

const disposers: (() => void)[] = [];

const mountHook = (options?: { silent?: boolean }) => {
  let mutation!: ReturnType<typeof useEditAppSettings>;

  const container = document.createElement('div');
  document.body.append(container);
  disposers.push(
    render(
      () => (
        <QueryClientProvider client={new QueryClient()}>
          <I18nProvider
            resources={LOCALE_RESOURCES}
            fallbackLocale={LOCALES.En}
          >
            {(() => {
              mutation = useEditAppSettings(options);
              return null;
            })()}
          </I18nProvider>
        </QueryClientProvider>
      ),
      container,
    ),
  );

  return mutation;
};

afterEach(() => {
  disposers.splice(0).forEach((dispose) => dispose());
  document.body.innerHTML = '';
  vi.clearAllMocks();
});

describe('useEditAppSettings', () => {
  it('should_only_log_a_failure_of_a_change_the_user_did_not_make', async () => {
    const err = new Error('disk full');
    mocks.editAppSettings.mockRejectedValue(err);
    const mutation = mountHook({ silent: true });

    await mutation.mutateAsync({ windowEffect: 'mica' }).catch(() => {});

    expect(mocks.logError).toHaveBeenCalledWith(
      'Failed to change app settings',
      err,
    );
    expect(mocks.showError).not.toHaveBeenCalled();
  });

  it('should_show_a_failure_of_a_change_the_user_made', async () => {
    const err = new Error('disk full');
    mocks.editAppSettings.mockRejectedValue(err);
    const mutation = mountHook();

    await mutation.mutateAsync({ windowEffect: 'mica' }).catch(() => {});

    expect(mocks.showError).toHaveBeenCalledWith(
      expect.objectContaining({ err }),
    );
    expect(mocks.logError).not.toHaveBeenCalled();
  });
});
