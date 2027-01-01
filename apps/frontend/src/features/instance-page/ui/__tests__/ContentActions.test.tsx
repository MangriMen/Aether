import { render } from '@solidjs/web';
import { QueryClient, QueryClientProvider } from '@tanstack/solid-query';
import { createStore, flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ContentFile } from '@/features/content';

import {
  RunningInstancesContext,
  type RunningInstancesContextValue,
} from '@/features/instance';
import { GlobalDialogRenderer, useGlobalDialog } from '@/shared/dialogs';
import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';
import { button } from '@/test/dom';
import { runningInstancesValue } from '@/test/runningInstances';
import { letMutationsRun, waitUntil } from '@/test/waitUntil';

const mocks = vi.hoisted(() => ({
  remove: vi.fn(),
  dependents: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const actual = await importOriginal<{ instanceCommands: object }>();

  return {
    ...actual,
    instanceCommands: {
      ...actual.instanceCommands,
      findContentDependents: mocks.dependents,
    },
  };
});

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
    useInstanceContents: () => ({
      data: () => ({
        'mods/b.jar': {
          contentPath: 'mods/b.jar',
          fileName: 'b.jar',
          name: null,
          metadata: { name: 'Mod Menu' },
          disabled: true,
        },
        'mods/c.jar': {
          contentPath: 'mods/c.jar',
          fileName: 'c.jar',
          name: null,
          metadata: { name: 'Sodium' },
          disabled: false,
        },
      }),
    }),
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
let setRunning: (id: string, isRunning: boolean) => void;

const buttonByText = (text: string) =>
  [...document.querySelectorAll('button')].find((b) =>
    b.textContent.includes(text),
  );

beforeEach(() => {
  mocks.remove.mockReset().mockResolvedValue(undefined);
  mocks.dependents
    .mockReset()
    .mockResolvedValue({ contentPaths: [], isComplete: true });

  const [state, setState] = createStore<RunningInstancesContextValue[0]>({
    instances: {},
  });

  setRunning = (id, isRunning) => {
    setState((draft) => {
      draft.instances[id] = isRunning
        ? { isLoading: false, isRunning }
        : undefined;
    });
    flush();
  };

  dispose = render(
    () => (
      <QueryClientProvider client={new QueryClient()}>
        <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
          <RunningInstancesContext value={runningInstancesValue(state)}>
            <ContentActions instanceId='inst' content={content} />
            <GlobalDialogRenderer />
          </RunningInstancesContext>
        </I18nProvider>
      </QueryClientProvider>
    ),
    document.body,
  );
});

afterEach(() => {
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
  const remove = button(document, 'Remove')!;

  expect(remove.hasAttribute('data-destructive')).toBe(true);
  remove.click();
  // The dialog opens and portals its content on flush.
  flush();
};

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

  it('names the mods that need the file', async () => {
    mocks.dependents.mockResolvedValue({
      contentPaths: ['mods/b.jar'],
      isComplete: true,
    });
    clickRemoveIcon();

    await waitUntil(() =>
      expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
        'Needed by:Mod Menu (already disabled)Startup may fail after the removal.',
      ),
    );
    expect(mocks.dependents).toHaveBeenCalledWith('inst', ['mods/a.jar']);
  });

  const disableCheckbox = () =>
    document.querySelector<HTMLInputElement>(
      '[role="dialog"] input[type="checkbox"]',
    );

  const askWithDependents = async (contentPaths: string[]) => {
    mocks.dependents.mockResolvedValue({ contentPaths, isComplete: true });
    clickRemoveIcon();
    await waitUntil(() =>
      expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
        'Needed by',
      ),
    );
  };

  it('should_remove_without_disabling_when_the_box_is_left_unchecked', async () => {
    await askWithDependents(['mods/c.jar']);
    expect(disableCheckbox()!.checked).toBe(false);

    buttonByText('Remove')!.click();

    await vi.waitFor(() => expect(mocks.remove).toHaveBeenCalled());
    expect(mocks.remove.mock.calls[0]![0]).toEqual({
      id: 'inst',
      paths: ['mods/a.jar'],
    });
  });

  it('should_pass_the_enabled_dependents_when_the_box_is_checked', async () => {
    await askWithDependents(['mods/b.jar', 'mods/c.jar']);

    disableCheckbox()!.click();
    flush();
    buttonByText('Remove')!.click();

    await vi.waitFor(() =>
      expect(mocks.remove).toHaveBeenCalledWith({
        id: 'inst',
        paths: ['mods/a.jar'],
        disable: ['mods/c.jar'],
      }),
    );
  });

  it('should_not_offer_to_disable_when_every_dependent_is_disabled', async () => {
    await askWithDependents(['mods/b.jar']);

    expect(disableCheckbox()).toBeNull();
  });

  it.each([
    ['is still looked up', () => new Promise(() => {})],
    ['cannot be looked up', () => Promise.reject(new Error('no network'))],
  ])(
    'asks the plain question and removes while who needs the file %s',
    async (_, answer) => {
      mocks.dependents.mockImplementation(answer);
      clickRemoveIcon();
      await letMutationsRun();

      const dialog = document.querySelector('[role="dialog"]')!;
      expect(dialog.textContent).not.toContain('Needed by');
      expect(dialog.textContent).not.toContain('no network');

      buttonByText('Remove')!.click();
      await vi.waitFor(() => expect(mocks.remove).toHaveBeenCalled());
    },
  );

  it('warns while the game of this instance runs, as the question stays open', () => {
    const dialogText = () =>
      document.querySelector('[role="dialog"]')!.textContent;
    const WARNING = 'The game is running: it may crash';

    setRunning('other', true);
    clickRemoveIcon();
    expect(dialogText()).not.toContain(WARNING);

    setRunning('inst', true);
    expect(dialogText()).toContain(WARNING);

    setRunning('inst', false);
    expect(dialogText()).not.toContain(WARNING);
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
