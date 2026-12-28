import { createSignal, flush, Show } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { LOCALE_RESOURCES } from '@/shared/i18n';
import { deferred } from '@/test/deferred';
import { button } from '@/test/dom';
import { renderWithLanguage } from '@/test/renderWithLanguage';
import { letMutationsRun, waitForText, waitUntil } from '@/test/waitUntil';

const mutate = vi.hoisted(() => vi.fn<(username: string) => Promise<void>>());

vi.mock('../../api/accountQueries', () => ({
  useCreateOfflineAccount: () => ({ mutate, isPending: false }),
}));

import { CreateOfflineAccountDialog } from '../CreateOfflineAccountDialog';

const openAndSubmit = async (name: string) => {
  const onOpenChange = vi.fn();
  const [isShown, setIsShown] = createSignal(true);

  renderWithLanguage(() => (
    <Show when={isShown()}>
      <CreateOfflineAccountDialog open onOpenChange={onOpenChange} />
    </Show>
  ));

  await waitUntil(() => expect(document.querySelector('input')).not.toBeNull());
  const input = document.querySelector('input')!;
  input.value = name;
  input.dispatchEvent(new InputEvent('input', { bubbles: true }));
  button(document, 'Create')!.click();
  await waitUntil(() => expect(mutate).toHaveBeenCalledWith(name));

  return {
    onOpenChange,
    remove: () => {
      setIsShown(false);
      flush();
    },
  };
};

beforeEach(() => {
  mutate.mockReset();
});

describe('CreateOfflineAccountDialog', () => {
  it('should_close_once_the_account_is_created', async () => {
    const request = deferred<void>();
    mutate.mockReturnValue(request.promise);
    const { onOpenChange } = await openAndSubmit('player');

    expect(onOpenChange).not.toHaveBeenCalled();
    request.resolve();

    await vi.waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it('should_not_close_anything_when_removed_before_the_request_ends', async () => {
    const request = deferred<void>();
    mutate.mockReturnValue(request.promise);
    const { onOpenChange, remove } = await openAndSubmit('player');

    remove();
    request.resolve();
    await letMutationsRun();

    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('should_show_why_the_backend_refused_the_name_and_stay_open', async () => {
    mutate.mockRejectedValue({
      type: 'auth',
      payload: { code: 'ACCOUNT_ALREADY_EXISTS' },
    });

    const { onOpenChange } = await openAndSubmit('player');

    await waitForText(
      document.body,
      LOCALE_RESOURCES.en.errors.auth.ACCOUNT_ALREADY_EXISTS,
    );
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
