import { render } from '@solidjs/web';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';

const mutate = vi.hoisted(() => vi.fn<() => Promise<void>>());

vi.mock('../../api/accountQueries', () => ({
  useCreateOfflineAccount: () => ({ mutate, isPending: false }),
}));
vi.mock('../CreateOfflineAccountForm', () => ({
  CreateOfflineAccountForm: (props: {
    onCreate: (name: string) => Promise<string | undefined>;
  }) => (
    <button data-testid='submit' onClick={() => props.onCreate('player')} />
  ),
}));

import { CreateOfflineAccountDialog } from '../CreateOfflineAccountDialog';

let dispose: (() => void) | undefined;

const submit = () => {
  let finishRequest!: () => void;
  mutate.mockReturnValue(
    new Promise<void>((resolve) => {
      finishRequest = resolve;
    }),
  );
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
  document.querySelector<HTMLElement>('[data-testid="submit"]')!.click();

  return { finishRequest, onOpenChange };
};

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('CreateOfflineAccountDialog', () => {
  it('should close once the account is created', async () => {
    const { finishRequest, onOpenChange } = submit();

    finishRequest();

    await vi.waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it('should not close anything when removed before the request ends', async () => {
    const { finishRequest, onOpenChange } = submit();

    dispose?.();
    dispose = undefined;
    finishRequest();
    await new Promise((resolve) => setTimeout(resolve));

    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
