import { render } from '@solidjs/web';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';
import { waitForText } from '@/test/waitUntil';

const mutate = vi.hoisted(() => vi.fn<() => Promise<void>>());

vi.mock('../../api/accountQueries', () => ({
  useCreateOfflineAccount: () => ({ mutate, isPending: false }),
}));

import { CreateOfflineAccountDialog } from '../CreateOfflineAccountDialog';

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('CreateOfflineAccountDialog errors', () => {
  it('should show why the backend refused the name and stay open', async () => {
    mutate.mockRejectedValue({
      type: 'auth',
      payload: { code: 'ACCOUNT_ALREADY_EXISTS' },
    });
    const onOpenChange = vi.fn();
    const container = document.createElement('div');
    document.body.append(container);

    dispose = render(
      () => (
        <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
          <CreateOfflineAccountDialog open onOpenChange={onOpenChange} />
        </I18nProvider>
      ),
      container,
    );

    const input = await vi.waitFor(() => {
      const found = document.querySelector('input');
      expect(found).not.toBeNull();
      return found!;
    });
    input.value = 'player';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector<HTMLElement>('button[type="submit"]')!.click();

    await waitForText(
      document.body,
      LOCALE_RESOURCES.en.errors.auth.ACCOUNT_ALREADY_EXISTS,
    );
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
