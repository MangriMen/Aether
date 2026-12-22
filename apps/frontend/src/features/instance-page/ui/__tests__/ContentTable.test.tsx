import { createSignal, flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import type { ContentFile } from '@/features/content';

import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

vi.mock('../ContentActions', () => ({ ContentActions: () => null }));
vi.mock('../HeaderActions', () => ({ HeaderActions: () => null }));
vi.mock('../SelectionToolbar', () => ({ SelectionToolbar: () => null }));
vi.mock('../ContentNameCell', () => ({
  ContentNameCell: (props: { file: ContentFile }) => (
    <p>{props.file.fileName}</p>
  ),
}));
vi.mock('../ContentVersionCell', () => ({ ContentVersionCell: () => null }));

import { ContentTable } from '../ContentTable';

const queryTest = setupQueryTest();

const files = Array.from(
  { length: 45 },
  (_, i) =>
    ({
      contentPath: `mods/m${i}.jar`,
      fileName: `m${String(i).padStart(2, '0')}.jar`,
      name: null,
      metadata: null,
      disabled: false,
    }) as unknown as ContentFile,
);

const setup = () => {
  const [search, setSearch] = createSignal<string | undefined>();
  const { container } = queryTest.mount(() => (
    <ContentTable data={files} instanceId='a' searchQuery={search()} />
  ));

  const names = () =>
    [...container.querySelectorAll('tbody p')].map((p) => p.textContent);
  const selection = () =>
    container.querySelector('[role="status"]')!.textContent;
  const nextPage = () =>
    [...container.querySelectorAll('button')]
      .find((button) => button.textContent === 'Next')!
      .click();
  const selectPage = () =>
    container.querySelector<HTMLElement>('thead input')!.click();

  return { search: setSearch, names, selection, nextPage, selectPage };
};

describe('ContentTable search', () => {
  it('filters the rows, drops the selection and returns to the first page', async () => {
    const table = setup();
    await waitUntil(() => expect(table.names()[0]).toBe('m44.jar'));

    table.nextPage();
    await waitUntil(() => expect(table.names()[0]).toBe('m24.jar'));
    table.selectPage();
    await waitUntil(() => expect(table.selection()).not.toBe(''));

    table.search('jar');
    // The page is reset in a microtask.
    await waitUntil(() => expect(table.names()[0]).toBe('m44.jar'));
    expect(table.selection()).toBe('');

    table.search('m1');
    flush();

    expect(table.names()).toHaveLength(10);
  });

  it('shows every row again when the search is emptied', async () => {
    const table = setup();
    await waitUntil(() => expect(table.names()).toHaveLength(20));

    table.search('m1');
    flush();
    expect(table.names()).toHaveLength(10);

    table.search('');
    flush();

    expect(table.names()).toHaveLength(20);
  });

  it('stays on the page when the first search is an empty one', async () => {
    const table = setup();
    await waitUntil(() => expect(table.names()[0]).toBe('m44.jar'));

    table.nextPage();
    await waitUntil(() => expect(table.names()[0]).toBe('m24.jar'));

    table.search('');
    flush();

    expect(table.names()[0]).toBe('m24.jar');
  });
});
