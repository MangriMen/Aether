import { createSignal, flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { LinkedContentSources } from '@/features/content';
import type * as Progress from '@/features/progress';
import type { SourceSearch } from '@/features/progress';
import type * as Ipc from '@/platform/ipc';

import { button, buttonNames } from '@/test/dom';
import { deferredCalls, setupQueryTest } from '@/test/queryTest';
import { chooseOption } from '@/test/select';
import { letMutationsRun, waitUntil } from '@/test/waitUntil';

const mocks = vi.hoisted(() => ({
  link: vi.fn(),
  providers: vi.fn(),
  contents: vi.fn(),
  cancel: vi.fn(),
  search: (): SourceSearch | undefined => undefined,
}));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<typeof Ipc>()),
  instanceCommands: {
    linkContentSources: mocks.link,
    listContentProviders: mocks.providers,
    listContent: mocks.contents,
  },
}));
vi.mock('@/features/progress', async (importOriginal) => ({
  ...(await importOriginal<typeof Progress>()),
  cancelProgress: mocks.cancel,
  useSourceSearch: (instanceId: () => string) => () =>
    instanceId() === 'one' ? mocks.search() : undefined,
}));

import { LinkSourcesDialog } from '../LinkSourcesDialog';

const calls = deferredCalls<LinkedContentSources>(mocks.link);
const { mount } = setupQueryTest();

const provider = (id: string, name: string, identifiesFiles: boolean) => ({
  pluginId: 'plugin',
  capability: { id, name, description: null, icon: null, platform: id },
  identifiesFiles,
});

const PATHS = ['mods/a.jar', 'mods/b.jar', 'mods/c.jar'];

const nothing: LinkedContentSources = {
  linked: [],
  notFound: [],
  copies: [],
  otherLoader: [],
  unchecked: [],
};

const searchOf = (changes: Partial<SourceSearch> = {}): SourceSearch => ({
  barId: 'bar',
  checked: 1,
  total: 3,
  isAsking: false,
  cancel: 'open',
  ...changes,
});

const cancelled = {
  type: 'instance',
  payload: { code: 'CANCELLED' },
};

const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]')!;

const press = (name: string) => {
  button(dialog(), name)!.click();
  flush();
};

const isBlocked = (name: string) =>
  button(dialog(), name)!.getAttribute('aria-disabled') === 'true';

const open = async () => {
  const [search, setSearch] = createSignal<SourceSearch>();
  const onOpenChange = vi.fn();

  mocks.search = search;
  mount(() => (
    <LinkSourcesDialog
      open
      onOpenChange={onOpenChange}
      instanceId='one'
      contentPaths={PATHS}
    />
  ));
  await waitUntil(() => expect(isBlocked('Search')).toBe(false));

  return {
    onOpenChange,
    report: (value: SourceSearch | undefined) => {
      setSearch(() => value);
      flush();
    },
  };
};

const startSearch = async () => {
  press('Search');
  await waitUntil(() => expect(button(dialog(), 'Search')).toBeUndefined());
};

beforeEach(() => {
  mocks.cancel.mockReset().mockResolvedValue(undefined);
  mocks.contents.mockReset().mockResolvedValue({});
  mocks.providers
    .mockReset()
    .mockResolvedValue([
      provider('deaf', 'Deaf', false),
      provider('first', 'First', true),
      provider('second', 'Second', true),
    ]);
});

describe('LinkSourcesDialog', () => {
  it('should_ask_the_chosen_source_and_name_those_that_cannot_look_up_files', async () => {
    await open();

    expect(dialog().textContent).toContain('Cannot look up files: Deaf');
    const select = dialog().querySelector('[aria-haspopup="listbox"]')!;
    expect(select.textContent).toContain('First');

    await chooseOption(select, 'Second');
    await startSearch();

    expect(mocks.link).toHaveBeenCalledWith(
      'one',
      { pluginId: 'plugin', capabilityId: 'second' },
      PATHS,
    );
  });

  it('should_tell_how_far_the_search_is', async () => {
    const { report } = await open();

    await startSearch();
    report(searchOf());
    expect(dialog().textContent).toContain('Checked 1 of 3');

    report(searchOf({ checked: 3, isAsking: true }));
    expect(dialog().textContent).toContain('Searching: First');
  });

  it.each(['Cancel', 'Close'])(
    'should_call_the_search_off_and_close_once_it_has_ended_when_%s_is_pressed',
    async (name) => {
      const { onOpenChange, report } = await open();

      await startSearch();
      report(searchOf());
      press(name);

      expect(mocks.cancel).toHaveBeenCalledExactlyOnceWith('bar');
      expect(dialog().textContent).toContain('Cancelling…');
      expect(isBlocked('Cancel')).toBe(true);
      expect(onOpenChange).not.toHaveBeenCalled();

      await calls.fail(0, cancelled);
      await waitUntil(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    },
  );

  it('should_call_the_search_off_when_its_bar_comes_after_the_cancel', async () => {
    const { report } = await open();

    await startSearch();
    press('Cancel');
    expect(mocks.cancel).not.toHaveBeenCalled();

    report(searchOf());
    expect(mocks.cancel).toHaveBeenCalledExactlyOnceWith('bar');
  });

  it('should_wait_for_the_result_when_it_is_too_late_to_cancel', async () => {
    const { onOpenChange, report } = await open();

    await startSearch();
    report(searchOf({ cancel: 'closed' }));
    press('Cancel');
    press('Close');

    expect(isBlocked('Cancel')).toBe(true);
    expect(mocks.cancel).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();

    await calls.answer(0, { ...nothing, linked: PATHS });
    await waitUntil(() =>
      expect(dialog().textContent).toContain('Source found: 3 of 3'),
    );
    expect(buttonNames(dialog())).toEqual(['Done', 'Close']);

    press('Done');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('should_list_only_the_reasons_that_left_files_without_a_source', async () => {
    mocks.contents.mockResolvedValue({
      'mods/a.jar': {
        fileName: 'a.jar',
        metadata: { name: 'Sodium' },
        contentPath: 'mods/a.jar',
      },
    });
    await open();

    await startSearch();
    await calls.answer(0, {
      ...nothing,
      linked: ['mods/a.jar'],
      copies: [{ linked: ['mods/a.jar'], files: ['mods/b.jar'] }],
      unchecked: ['mods/c.jar'],
    });
    await waitUntil(() => expect(dialog().textContent).toContain('Sodium'));

    const groups = [...dialog().querySelectorAll('details')];
    expect(
      groups.map((group) => group.querySelector('summary')!.textContent),
    ).toEqual(['Copies: 1', 'Could not be checked: 1']);
    expect(
      [...groups[0]!.querySelectorAll('li')].map((item) => item.textContent),
    ).toEqual(['Sodium (linked)', 'b.jar']);
  });

  it('should_show_why_the_search_failed_and_run_it_again_on_retry', async () => {
    const { onOpenChange } = await open();

    await startSearch();
    await calls.fail(0, {
      type: 'instance',
      payload: { code: 'CONTENT_PROVIDER_UNAVAILABLE' },
    });
    await waitUntil(() =>
      expect(dialog().querySelector('[role="alert"]')?.textContent).toContain(
        'Failed to find the source',
      ),
    );
    expect(onOpenChange).not.toHaveBeenCalled();

    press('Retry');
    await calls.answer(1, { ...nothing, notFound: PATHS });
    await waitUntil(() =>
      expect(dialog().textContent).toContain('Source found: 0 of 3'),
    );
    await letMutationsRun();
    expect(mocks.link).toHaveBeenCalledTimes(2);
  });
});
