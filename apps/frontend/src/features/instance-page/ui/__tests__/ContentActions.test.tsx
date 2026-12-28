import { render } from '@solidjs/web';
import { QueryClient, QueryClientProvider } from '@tanstack/solid-query';
import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ContentFile } from '@/features/content';

import { GlobalDialogRenderer, useGlobalDialog } from '@/shared/dialogs';
import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';
import { waitUntil } from '@/test/waitUntil';

const mocks = vi.hoisted(() => ({
  remove: vi.fn(),
}));

vi.mock('@/features/content', async (importOriginal) => {
  // A real mutation: `mutate` is a transaction in query 6, which is what holds queued writes.
  const { useMutation } = await import('@tanstack/solid-query');

  return {
    ...(await importOriginal<Record<string, unknown>>()),
    useRemoveContents: () =>
      useMutation(() => ({
        mutationFn: (variables: unknown) =>
          mocks.remove(variables) as Promise<unknown>,
      })),
    useEnableContents: () => ({ mutate: vi.fn() }),
    useDisableContents: () => ({ mutate: vi.fn() }),
  };
});

vi.mock('@/features/instance', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useRevealInExplorer: () => ({ mutate: vi.fn() }),
}));

import { ContentActions } from '../ContentActions';

const content = {
  contentPath: 'mods/a.jar',
  fileName: 'a.jar',
  name: null,
  metadata: null,
  disabled: false,
} as unknown as ContentFile;

let dispose: (() => void) | undefined;

const buttonByText = (text: string) =>
  [...document.querySelectorAll('button')].find((b) =>
    b.textContent.includes(text),
  );

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  mocks.remove.mockReset().mockResolvedValue(undefined);
  dispose = render(
    () => (
      <QueryClientProvider client={new QueryClient()}>
        <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
          <ContentActions instanceId='inst' content={content} />
          <GlobalDialogRenderer />
        </I18nProvider>
      </QueryClientProvider>
    ),
    document.body,
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';

  const [, setStore] = useGlobalDialog();
  setStore((store) => {
    store.dialogs = {};
  });
  flush();
});

const clickRemoveIcon = () => {
  document
    .querySelector<HTMLButtonElement>('button[class*="destructive"]')!
    .click();
  // The dialog opens and portals its content on flush.
  flush();
};

/** A mutation calls its function a few microtasks after `mutate`. */
const letMutationsRun = () => new Promise((resolve) => setTimeout(resolve));

describe('ContentActions remove', () => {
  it('asks before removing and does not call the mutation yet', async () => {
    clickRemoveIcon();
    await letMutationsRun();

    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      'a.jar',
    );
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it('removes the file after the confirmation', async () => {
    clickRemoveIcon();
    buttonByText('Remove')!.click();

    // The mutation runs its function on the next tick.
    await vi.waitFor(() =>
      expect(mocks.remove).toHaveBeenCalledWith({
        id: 'inst',
        paths: ['mods/a.jar'],
      }),
    );
  });

  // The mutation is a transaction that holds writes queued before it, so closing the dialog must
  // not wait for the removal to end.
  it('closes the dialog at once while the removal still runs', async () => {
    mocks.remove.mockReturnValue(new Promise(() => {}));
    clickRemoveIcon();
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();

    buttonByText('Remove')!.click();
    await vi.waitFor(() => expect(mocks.remove).toHaveBeenCalled());
    flush();

    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('does not remove the file when cancelled', async () => {
    clickRemoveIcon();
    buttonByText('Cancel')!.click();
    await waitUntil(() =>
      expect(document.querySelector('[role="dialog"]')).toBeNull(),
    );
    await letMutationsRun();

    expect(mocks.remove).not.toHaveBeenCalled();
  });
});
