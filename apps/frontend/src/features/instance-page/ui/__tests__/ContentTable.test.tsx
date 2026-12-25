import { createSignal, createStore, flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import type { ContentFile } from '@/features/content';

import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

vi.mock('../ContentActions', () => ({ ContentActions: () => null }));
vi.mock('../HeaderActions', () => ({ HeaderActions: () => null }));
vi.mock('../SelectionToolbar', () => ({
  SelectionToolbar: (props: {
    selectedRows: { rows: { original: ContentFile }[] };
  }) => (
    <output>
      {props.selectedRows.rows.map((row) => row.original.contentPath).join()}
    </output>
  ),
}));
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

const queries = (container: HTMLElement) => ({
  names: () =>
    [...container.querySelectorAll('tbody p')].map((p) => p.textContent),
  nextPage: () =>
    [...container.querySelectorAll('button')]
      .find((button) => button.textContent === 'Next')!
      .click(),
});

const setup = () => {
  const [search, setSearch] = createSignal<string | undefined>();
  const { container } = queryTest.mount(() => (
    <ContentTable data={files} instanceId='a' searchQuery={search()} />
  ));

  const selection = () =>
    container.querySelector('[role="status"]')!.textContent;
  const selectPage = () =>
    container.querySelector<HTMLElement>('thead input')!.click();

  return {
    search: setSearch,
    selection,
    selectPage,
    ...queries(container),
  };
};

describe('ContentTable search', () => {
  it('filters the rows, drops the selection and returns to the first page', async () => {
    const table = setup();
    await waitUntil(() => expect(table.names()[0]).toBe('m00.jar'));

    table.nextPage();
    await waitUntil(() => expect(table.names()[0]).toBe('m20.jar'));
    table.selectPage();
    await waitUntil(() => expect(table.selection()).not.toBe(''));

    table.search('jar');
    flush();
    expect(table.names()[0]).toBe('m00.jar');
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
    await waitUntil(() => expect(table.names()[0]).toBe('m00.jar'));

    table.nextPage();
    await waitUntil(() => expect(table.names()[0]).toBe('m20.jar'));

    table.search('');
    flush();

    expect(table.names()[0]).toBe('m20.jar');
  });
});

describe('ContentTable files that change in place', () => {
  it('does not count a selected file that left the search', async () => {
    const [store, setStore] = createStore({
      files: files.slice(0, 2).map((file) => ({ ...file })),
    });
    const { container } = queryTest.mount(() => (
      <ContentTable data={store.files} instanceId='a' searchQuery='jar' />
    ));
    const table = queries(container);
    await waitUntil(() => expect(table.names()).toHaveLength(2));
    container.querySelector<HTMLElement>('thead input')!.click();
    flush();

    setStore((draft) => {
      draft.files[0]!.fileName = 'Sodium';
    });
    flush();

    expect(table.names()).toEqual(['m01.jar']);
    expect(container.querySelector('output')!.textContent).toBe('mods/m1.jar');
  });
});

describe('ContentTable pages', () => {
  it('shows the rows of the new last page when the list shrinks', async () => {
    const [data, setData] = createSignal(files);
    const { container } = queryTest.mount(() => (
      <ContentTable data={data()} instanceId='a' />
    ));
    const table = queries(container);

    await waitUntil(() => expect(table.names()[0]).toBe('m00.jar'));
    table.nextPage();
    flush();
    table.nextPage();
    await waitUntil(() => expect(table.names()).toHaveLength(5));

    setData(files.slice(0, 40));
    flush();

    expect(table.names()).toHaveLength(20);
    expect(table.names()[0]).toBe('m20.jar');
  });
});
