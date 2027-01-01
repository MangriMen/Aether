import { createSignal, flush, Show } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ContentFile, LinkedContentSources } from '@/features/content';
import type * as Instance from '@/features/instance';
import type * as Ipc from '@/platform/ipc';

import {
  dismissDialogsWithoutUrl,
  GlobalDialogRenderer,
} from '@/shared/dialogs';
import { button } from '@/test/dom';
import { deferredCalls, setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const mocks = vi.hoisted(() => ({
  link: vi.fn(),
  providers: vi.fn(),
  contents: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<typeof Ipc>()),
  instanceCommands: {
    linkContentSources: mocks.link,
    listContentProviders: mocks.providers,
    listContent: mocks.contents,
  },
}));
vi.mock('@/features/instance', async (importOriginal) => ({
  ...(await importOriginal<typeof Instance>()),
  useInstance: () => ({ data: () => ({ installStage: 'installed' }) }),
}));

import { FindSourcesButton } from '../FindSourcesButton';

const calls = deferredCalls<LinkedContentSources>(mocks.link);
const { mount } = setupQueryTest();

const PATH = 'mods/a.jar';

const file = (updateProviderId: object | null) =>
  ({ contentPath: PATH, metadata: null, updateProviderId }) as ContentFile;

const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');

/** The page beside the frame of the window, with a search started from it. */
const startSearch = async () => {
  const [isOnPage, setIsOnPage] = createSignal(true);
  const [files, setFiles] = createSignal([file(null)]);

  const { container } = mount(() => (
    <>
      <button type='button'>Home</button>
      <Show when={isOnPage()}>
        <div role='tabpanel'>
          <input />
          <FindSourcesButton instanceId='one' files={files()} />
        </div>
      </Show>
      <GlobalDialogRenderer />
    </>
  ));

  const opener = button(container, 'Find source')!;
  opener.focus();
  opener.click();
  await waitUntil(() =>
    expect(button(dialog()!, 'Search')!.getAttribute('aria-disabled')).not.toBe(
      'true',
    ),
  );
  button(dialog()!, 'Search')!.click();
  await waitUntil(() => expect(calls.count).toBe(1));

  return {
    container,
    leave: () => {
      setIsOnPage(false);
      dismissDialogsWithoutUrl();
      flush();
    },
    linkAll: () => {
      setFiles([file({ pluginId: 'a', capabilityId: 'b' })]);
      flush();
    },
  };
};

beforeEach(() => {
  mocks.contents.mockReset().mockResolvedValue({});
  mocks.providers.mockReset().mockResolvedValue([
    {
      pluginId: 'plugin',
      capability: { id: 'one', name: 'One', platform: 'one' },
      identifiesFiles: true,
    },
  ]);
});

describe('the focus after a search for sources', () => {
  it('should_go_to_what_is_beside_the_button_when_the_search_left_no_need_for_it', async () => {
    const { container, linkAll } = await startSearch();

    await calls.answer(0, {
      linked: [PATH],
      notFound: [],
      copies: [],
      otherLoader: [],
      unchecked: [],
    });
    await waitUntil(() => expect(button(dialog()!, 'Done')).toBeDefined());
    linkAll();
    expect(button(container, 'Find source')).toBeUndefined();

    button(dialog()!, 'Done')!.click();
    await waitUntil(() => expect(dialog()).toBeNull());

    await waitUntil(() =>
      expect(document.activeElement).toBe(container.querySelector('input')),
    );
  });

  it('should_go_to_nothing_of_the_frame_when_the_page_was_left', async () => {
    const { leave } = await startSearch();
    const onFocusBack = vi.fn();
    // Kobalte's, once the dialog is gone: before it the focus is nowhere either way.
    dialog()!.addEventListener('focusTrap.finalFocus', onFocusBack);

    leave();
    await waitUntil(() => expect(onFocusBack).toHaveBeenCalled());

    expect(document.activeElement).toBe(document.body);
  });
});
