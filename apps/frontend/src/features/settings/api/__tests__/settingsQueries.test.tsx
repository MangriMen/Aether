import { afterEach, describe, expect, it, vi } from 'vitest';

import { setupQueryTest } from '@/test/queryTest';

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

const { mount } = setupQueryTest();

const mountHook = () => {
  let mutation!: ReturnType<typeof useEditSettings>;

  const { client } = mount(() => {
    mutation = useEditSettings();

    return null;
  });

  return { mutation, queryClient: client };
};

const edit = {
  platformProvider: { platform: 'curseforge', providerId: null },
};

afterEach(() => {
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
