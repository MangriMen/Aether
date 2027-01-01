import type { RowModel } from '@tanstack/table-core';

import { render } from '@solidjs/web';
import { QueryClient, QueryClientProvider } from '@tanstack/solid-query';
import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ContentFile } from '@/features/content';
import type { AppTableFeatures } from '@/shared/ui-kit';

import { RunningInstancesContext } from '@/features/instance';
import { GlobalDialogRenderer, useGlobalDialog } from '@/shared/dialogs';
import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';
import { button } from '@/test/dom';
import { runningInstancesValue } from '@/test/runningInstances';
import { letMutationsRun, waitUntil } from '@/test/waitUntil';

const mocks = vi.hoisted(() => ({
  remove: vi.fn(),
  dependents: vi.fn(),
  link: vi.fn(),
  providers: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const actual = await importOriginal<{ instanceCommands: object }>();

  return {
    ...actual,
    instanceCommands: {
      ...actual.instanceCommands,
      findContentDependents: mocks.dependents,
      linkContentSources: mocks.link,
      listContentProviders: mocks.providers,
    },
  };
});

vi.mock('@/features/content', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useRemoveContents: () => ({ mutate: mocks.remove }),
  useEnableContents: () => ({ mutate: vi.fn() }),
  useDisableContents: () => ({ mutate: vi.fn() }),
  useInstanceContents: () => ({ data: () => undefined }),
}));

import { SelectionToolbar } from '../SelectionToolbar';

const file = (path: string) =>
  ({
    contentPath: path,
    fileName: path,
    name: null,
    metadata: null,
    updateProviderId: path.includes('linked')
      ? { pluginId: 'aether', capabilityId: 'modrinth' }
      : null,
    disabled: false,
  }) as unknown as ContentFile;

const rowsOf = (paths: string[]) =>
  ({
    rows: paths.map((path) => ({ original: file(path) })),
  }) as unknown as RowModel<AppTableFeatures, ContentFile>;

let dispose: (() => void) | undefined;

const mount = (paths: string[], total: number) => {
  const onSelectAll = vi.fn();
  const onClear = vi.fn();
  dispose = render(
    () => (
      <QueryClientProvider client={new QueryClient()}>
        <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
          <RunningInstancesContext value={runningInstancesValue()}>
            <SelectionToolbar
              instanceId='inst'
              selectedRows={rowsOf(paths)}
              totalCount={total}
              onSelectAll={onSelectAll}
              onClear={onClear}
            />
            <GlobalDialogRenderer />
          </RunningInstancesContext>
        </I18nProvider>
      </QueryClientProvider>
    ),
    document.body,
  );
  return { onSelectAll, onClear };
};

const buttonByText = (text: string) =>
  [...document.querySelectorAll('button')].find((b) =>
    b.textContent.includes(text),
  );

beforeEach(() => {
  mocks.remove.mockReset().mockResolvedValue(undefined);
  mocks.dependents
    .mockReset()
    .mockResolvedValue({ contentPaths: [], isComplete: true });
  // Never answers: what is asked for is all that is looked at.
  mocks.link.mockReset().mockReturnValue(new Promise(() => {}));
  mocks.providers.mockReset().mockResolvedValue([
    {
      pluginId: 'aether',
      capability: { id: 'modrinth', name: 'Modrinth' },
      identifiesFiles: true,
    },
  ]);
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

const disableCheckbox = () =>
  document.querySelector<HTMLInputElement>(
    '[role="dialog"] input[type="checkbox"]',
  );

const pressDelete = () => {
  const remove = button(document, 'Delete')!;

  expect(remove.hasAttribute('data-destructive')).toBe(true);
  remove.click();
  // The dialog opens and portals its content on flush.
  flush();
};

describe('SelectionToolbar', () => {
  it('shows the counts and selects everything on every page', () => {
    const { onSelectAll } = mount(['a', 'b'], 45);

    expect(document.body.textContent).toContain('Selected: 2 of 45');
    buttonByText('Select all (45)')!.click();

    expect(onSelectAll).toHaveBeenCalledTimes(1);
  });

  it('hides select all once everything is selected', () => {
    const { onClear } = mount(['a', 'b'], 2);

    expect(buttonByText('Select all')).toBeUndefined();
    buttonByText('Clear selection')!.click();

    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('clears the selection after the confirmed removal, not before', async () => {
    const { onClear } = mount(['mods/a.jar', 'mods/b.jar'], 2);

    pressDelete();

    expect(mocks.remove).not.toHaveBeenCalled();
    expect(onClear).not.toHaveBeenCalled();

    buttonByText('Remove')!.click();

    await vi.waitFor(() => expect(onClear).toHaveBeenCalledTimes(1));
    expect(mocks.remove).toHaveBeenCalledWith({
      id: 'inst',
      paths: ['mods/a.jar', 'mods/b.jar'],
    });
  });

  it('should_pass_the_dependents_to_disable_when_several_are_removed', async () => {
    mocks.dependents.mockResolvedValue({
      contentPaths: ['mods/c.jar', 'mods/d.jar'],
      isComplete: true,
    });
    mount(['mods/a.jar', 'mods/b.jar'], 4);

    pressDelete();
    await waitUntil(() => expect(disableCheckbox()).not.toBeNull());
    disableCheckbox()!.click();
    flush();
    buttonByText('Remove')!.click();

    await vi.waitFor(() =>
      expect(mocks.remove).toHaveBeenCalledWith({
        id: 'inst',
        paths: ['mods/a.jar', 'mods/b.jar'],
        disable: ['mods/c.jar', 'mods/d.jar'],
      }),
    );
  });

  it('names what needs any of several removed files', async () => {
    mocks.dependents.mockResolvedValue({
      contentPaths: ['mods/c.jar'],
      isComplete: false,
    });
    mount(['mods/a.jar', 'mods/b.jar'], 3);

    pressDelete();

    await waitUntil(() =>
      expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
        'What you remove is needed by:c.jarStartup may fail after the removal. The list may be incomplete.',
      ),
    );
    expect(mocks.dependents).toHaveBeenCalledWith('inst', [
      'mods/a.jar',
      'mods/b.jar',
    ]);
  });

  it('should_look_up_only_the_selected_files_without_a_source', async () => {
    mount(['mods/linked.jar'], 3);
    expect(button(document, 'Find source')).toBeUndefined();
    dispose?.();

    mount(['mods/linked.jar', 'mods/a.jar'], 3);
    button(document, 'Find source')!.click();
    flush();
    await waitUntil(() =>
      expect(buttonByText('Search')?.hasAttribute('aria-disabled')).toBe(false),
    );
    buttonByText('Search')!.click();

    await vi.waitFor(() =>
      expect(mocks.link).toHaveBeenCalledWith(
        'inst',
        { pluginId: 'aether', capabilityId: 'modrinth' },
        ['mods/a.jar'],
      ),
    );
  });

  it('removes nothing and keeps the selection when the removal is refused', async () => {
    const { onClear } = mount(['mods/a.jar', 'mods/b.jar'], 2);

    pressDelete();
    buttonByText('Cancel')!.click();
    await waitUntil(() =>
      expect(document.querySelector('[role="dialog"]')).toBeNull(),
    );
    await letMutationsRun();

    expect(mocks.remove).not.toHaveBeenCalled();
    expect(onClear).not.toHaveBeenCalled();
  });
});
