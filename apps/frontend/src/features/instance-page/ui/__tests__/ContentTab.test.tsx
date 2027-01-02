import { createSignal, flush, For } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import {
  alert,
  deferredCalls,
  hasSkeleton,
  retryButton,
  setupQueryTest,
} from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({ listContent: vi.fn() }));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  instanceCommands: commands,
}));
vi.mock('@solidjs/router', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useNavigate: () => vi.fn(),
}));
vi.mock('../InstallContentButton', () => ({
  InstallContentButton: () => null,
}));
vi.mock('../FindSourcesButton', () => ({
  FindSourcesButton: (props: { files: unknown[] }) => (
    <i data-files={props.files.length} />
  ),
}));
vi.mock('../ContentTable', () => ({
  ContentTable: (props: {
    data: { fileName: string }[];
    searchQuery?: string;
  }) => (
    <div data-search={props.searchQuery ?? ''}>
      <For each={props.data}>{(file) => <p>{file.fileName}</p>}</For>
    </div>
  ),
}));

import type { Instance } from '@/features/instance';

import { ContentTab } from '../ContentTab';

const calls = deferredCalls(commands.listContent);
const queryTest = setupQueryTest();

const instance = {
  id: 'a',
  loader: 'fabric',
  installStage: 'installed',
} as Instance;

const mount = () => queryTest.mount(() => <ContentTab instance={instance} />);

const oneFile = { 'mods/one.jar': { fileName: 'one.jar' } };

const searchField = (container: HTMLElement) =>
  container.querySelector<HTMLInputElement>('input[type="text"]')!;
const appliedSearch = (container: HTMLElement) =>
  container.querySelector<HTMLElement>('[data-search]')!.dataset.search;

const typeSearch = (container: HTMLElement, query: string) => {
  const field = searchField(container);

  field.value = query;
  field.dispatchEvent(new InputEvent('input', { bubbles: true }));
  flush();
};

describe('ContentTab', () => {
  it('should_show_the_search_that_still_applies_when_the_list_comes_back', async () => {
    const { client, container } = mount();
    await calls.answer(0, oneFile);
    await waitUntil(() => expect(container.textContent).toBe('one.jar'));
    typeSearch(container, 'one');

    void client.refetchQueries();
    await calls.answer(1, {});
    await waitUntil(() => expect(searchField(container)).toBeNull());
    void client.refetchQueries();
    await calls.answer(2, oneFile);
    await waitUntil(() => expect(container.textContent).toBe('one.jar'));

    expect(searchField(container).value).toBe('one');
    expect(appliedSearch(container)).toBe('one');
  });

  it('should_have_a_row_of_its_own_for_the_search_only_where_there_is_one', async () => {
    const { client, container } = mount();
    await calls.answer(0, oneFile);
    await waitUntil(() => expect(container.textContent).toBe('one.jar'));
    const row = searchField(container).closest('div[class*="items-center"]')!;

    typeSearch(container, 'nothing like it');
    expect(row.querySelector('[data-files="1"]')).not.toBeNull();

    // Above the table, not inside it or beside the tabs.
    expect(row.nextElementSibling?.matches('[data-search]')).toBe(true);

    void client.refetchQueries();
    await calls.answer(1, {});
    await waitUntil(() => expect(searchField(container)).toBeNull());
    expect(container.querySelector('input')).toBeNull();
  });

  it('should_drop_the_search_for_another_instance', async () => {
    const [shown, setShown] = createSignal(instance);
    const { container } = queryTest.mount(() => (
      <ContentTab instance={shown()} />
    ));
    await calls.answer(0, oneFile);
    await waitUntil(() => expect(container.textContent).toBe('one.jar'));
    typeSearch(container, 'one');

    setShown({ ...instance, id: 'b' });
    flush();
    await calls.answer(1, oneFile);
    await waitUntil(() => expect(searchField(container)).not.toBeNull());

    expect(searchField(container).value).toBe('');
    expect(appliedSearch(container)).toBe('');
  });

  it('should_show_a_skeleton_and_not_that_there_is_no_content_before_the_answer', async () => {
    const { container } = mount();

    expect(container.textContent).toBe('');
    await waitUntil(() => expect(hasSkeleton(container)).toBe(true));
    expect(container.textContent).toBe('');

    await calls.answer(0, {});
    await waitUntil(() =>
      expect(container.textContent).toContain('No content installed'),
    );
    expect(hasSkeleton(container)).toBe(false);
    queryTest.expectNothingLeaked();
  });

  it('should_offer_a_retry_when_the_first_load_fails', async () => {
    const { container } = mount();

    await calls.fail(0);
    await waitUntil(() => expect(alert(container)).not.toBeNull());

    retryButton(container).click();
    await calls.answer(1, { 'mods/one.jar': { fileName: 'one.jar' } });
    await waitUntil(() => expect(container.textContent).toBe('one.jar'));
    queryTest.expectNothingLeaked();
  });

  it('should_keep_the_contents_through_a_refetch_and_its_failure', async () => {
    const { client, container } = mount();

    await calls.answer(0, { 'mods/one.jar': { fileName: 'one.jar' } });
    await waitUntil(() => expect(container.textContent).toBe('one.jar'));

    const refetch = client.refetchQueries();
    await waitUntil(() => expect(calls.count).toBe(2));
    expect(container.textContent).toBe('one.jar');

    await calls.fail(1);
    await refetch;
    expect(container.textContent).toBe('one.jar');
    queryTest.expectNothingLeaked();
  });
});
