import { createRoot, createSignal, createStore, flush } from 'solid-js';
import { describe, expect, it } from 'vitest';

import type { ContentFile } from '@/features/content';

import { createContentTable } from '../createContentTable';

const file = (path: string): ContentFile =>
  ({
    contentPath: path,
    fileName: path,
    name: null,
    metadata: null,
    disabled: false,
  }) as unknown as ContentFile;

const files = (count: number) =>
  Array.from({ length: count }, (_, i) => file(`mods/m${i}.jar`));

// Solid 2 applies writes and runs effects on flush, so the tests flush after
// setup and after each write before they read the table.
const setup = (initial: ContentFile[]) => {
  const ctx = createRoot((dispose) => {
    const [data, setData] = createSignal(initial);
    const [instanceId, setInstanceId] = createSignal('a');
    const [searchQuery, setSearchQuery] = createSignal<string>();
    const table = createContentTable({
      headerActions: () => null,
      contentActions: () => null,
      data,
      refetch: () => {},
      instanceId,
      searchQuery,
    });
    return { table, setData, setInstanceId, setSearchQuery, dispose };
  });
  flush();
  return ctx;
};

const selectedPaths = (table: ReturnType<typeof setup>['table']) =>
  table
    .getSelectedRowModel()
    .rows.map((row) => row.original.contentPath)
    .sort();

describe('createContentTable selection', () => {
  it('keeps the same files selected when the data arrives in another order', () => {
    const ctx = setup(files(5));
    ctx.table.setRowSelection({ 'mods/m1.jar': true, 'mods/m3.jar': true });
    flush();

    ctx.setData([...files(5)].reverse());
    flush();

    expect(selectedPaths(ctx.table)).toEqual(['mods/m1.jar', 'mods/m3.jar']);
    ctx.dispose();
  });

  it('forgets a removed file, so it does not come back selected', () => {
    const ctx = setup(files(5));
    ctx.table.setRowSelection({ 'mods/m1.jar': true, 'mods/m4.jar': true });
    flush();

    ctx.setData(files(4));
    flush();
    ctx.setData(files(5));
    flush();

    expect(selectedPaths(ctx.table)).toEqual(['mods/m1.jar']);
    ctx.dispose();
  });

  it('selects only the rows of the current page from the header checkbox', () => {
    const ctx = setup(files(45));

    ctx.table.toggleAllPageRowsSelected(true);
    flush();

    expect(ctx.table.getSelectedRowModel().rows).toHaveLength(20);
    ctx.dispose();
  });

  it('selects every row on every page for select all', () => {
    const ctx = setup(files(45));

    ctx.table.toggleAllRowsSelected(true);
    flush();

    expect(ctx.table.getSelectedRowModel().rows).toHaveLength(45);
    ctx.dispose();
  });

  it('narrows the rows to those matching the search', () => {
    const ctx = setup(files(12));

    ctx.setSearchQuery('M1');
    flush();

    expect(
      ctx.table.getFilteredRowModel().rows.map((row) => row.original.fileName),
    ).toEqual(['mods/m1.jar', 'mods/m10.jar', 'mods/m11.jar']);
    ctx.dispose();
  });

  it('drops the selection when the search changes', () => {
    const ctx = setup(files(5));
    ctx.table.toggleAllRowsSelected(true);
    flush();
    expect(selectedPaths(ctx.table)).toHaveLength(5);

    ctx.setSearchQuery('m1');
    flush();

    expect(selectedPaths(ctx.table)).toEqual([]);
    ctx.dispose();
  });

  it('drops the selection when the instance changes', () => {
    const ctx = setup(files(5));
    ctx.table.toggleAllRowsSelected(true);
    flush();
    expect(selectedPaths(ctx.table)).toHaveLength(5);

    ctx.setInstanceId('b');
    flush();

    expect(selectedPaths(ctx.table)).toEqual([]);
    ctx.dispose();
  });
});

// The rows are read as the table on screen reads them: that is when table-core recomputes them
// and may leave work in a microtask.
const settle = async ({ table }: ReturnType<typeof setup>) => {
  flush();
  table.getRowModel();
  await Promise.resolve();
  flush();
};

const onPage = async (page: number, count: number) => {
  const ctx = setup(files(count));
  await settle(ctx);
  ctx.table.setPageIndex(page);
  await settle(ctx);
  return ctx;
};

const pageOf = (table: ReturnType<typeof setup>['table']) => [
  table.atoms.pagination.get().pageIndex,
  table.getRowModel().rows.length,
];

// Metadata reaches the screen as a change of the file itself, inside the same list.
describe('createContentTable files that change in place', () => {
  const setupStore = (count: number) => {
    const ctx = createRoot((dispose) => {
      const [store, setStore] = createStore({ files: files(count) });
      const [searchQuery, setSearchQuery] = createSignal<string>();
      const table = createContentTable({
        headerActions: () => null,
        contentActions: () => null,
        data: () => store.files,
        refetch: () => {},
        searchQuery,
      });
      return { table, setStore, setSearchQuery, dispose };
    });
    flush();
    return ctx;
  };

  const rename = (
    ctx: ReturnType<typeof setupStore>,
    index: number,
    name: string,
  ) => {
    ctx.setStore((draft) => {
      draft.files[index]!.fileName = name;
    });
    flush();
  };

  const rows = (ctx: ReturnType<typeof setupStore>) =>
    ctx.table.getRowModel().rows;
  const names = (ctx: ReturnType<typeof setupStore>) =>
    rows(ctx).map((row) => row.original.fileName);

  it('sorts again when a title changes, keeping the rows', () => {
    const ctx = setupStore(3);
    ctx.table.setSorting([{ desc: false, id: 'name' }]);
    flush();
    const before = rows(ctx);

    rename(ctx, 0, 'mods/z.jar');

    expect(names(ctx)).toEqual(['mods/m1.jar', 'mods/m2.jar', 'mods/z.jar']);
    expect(rows(ctx)[2]).toBe(before[0]);
    ctx.dispose();
  });

  it('searches the title a file has now', () => {
    const ctx = setupStore(3);
    ctx.setSearchQuery('sodium');
    flush();
    expect(names(ctx)).toEqual([]);

    rename(ctx, 0, 'Sodium');
    expect(names(ctx)).toEqual(['Sodium']);

    rename(ctx, 0, 'Iris');
    expect(names(ctx)).toEqual([]);
    ctx.dispose();
  });

  it('sorts again when a version arrives', () => {
    const ctx = setupStore(3);
    ctx.table.setSorting([{ desc: false, id: 'version' }]);
    flush();
    expect(names(ctx)[0]).toBe('mods/m0.jar');

    ctx.setStore((draft) => {
      draft.files[0]!.versionMetadata = {
        versionNumber: 'z',
      } as ContentFile['versionMetadata'];
    });
    flush();

    expect(names(ctx)[2]).toBe('mods/m0.jar');
    ctx.dispose();
  });

  it('sorts numbers in names by value', () => {
    const ctx = setupStore(11);
    ctx.table.setSorting([{ desc: false, id: 'name' }]);
    flush();

    expect(names(ctx).slice(2, 4)).toEqual(['mods/m2.jar', 'mods/m3.jar']);
    expect(names(ctx)[10]).toBe('mods/m10.jar');
    ctx.dispose();
  });

  it('goes to the new last page when a title leaves the search', async () => {
    const ctx = setupStore(41);
    ctx.setSearchQuery('jar');
    flush();
    ctx.table.setPageIndex(2);
    flush();
    expect(rows(ctx)).toHaveLength(1);

    rename(ctx, 0, 'Sodium');
    await Promise.resolve();
    flush();

    expect(ctx.table.atoms.pagination.get().pageIndex).toBe(1);
    expect(rows(ctx)).toHaveLength(20);
    ctx.dispose();
  });
});

describe('createContentTable pages', () => {
  it.each([
    ['the same files arrive as a new list', files(45)],
    ['a file is removed', files(44)],
  ])('stays on the page when %s', async (_, next) => {
    const ctx = await onPage(1, 45);

    ctx.setData(next);
    await settle(ctx);

    expect(pageOf(ctx.table)).toEqual([1, 20]);
    ctx.dispose();
  });

  it('goes to the new last page when the current one is gone, and stays there', async () => {
    const ctx = await onPage(2, 45);

    ctx.setData(files(40));
    await settle(ctx);
    expect(pageOf(ctx.table)).toEqual([1, 20]);

    ctx.setData(files(45));
    await settle(ctx);
    expect(pageOf(ctx.table)).toEqual([1, 20]);
    ctx.dispose();
  });

  it('keeps the selection when the page moves back', async () => {
    const ctx = await onPage(2, 45);
    ctx.table.setRowSelection({ 'mods/m1.jar': true });
    await settle(ctx);

    ctx.setData(files(40));
    await settle(ctx);

    expect(selectedPaths(ctx.table)).toEqual(['mods/m1.jar']);
    ctx.dispose();
  });

  it.each([
    [
      'the search changes',
      (ctx: ReturnType<typeof setup>) => ctx.setSearchQuery('jar'),
    ],
    [
      'the instance changes',
      (ctx: ReturnType<typeof setup>) => {
        ctx.setInstanceId('b');
        ctx.setData(files(44));
      },
    ],
    [
      'the sorting changes',
      (ctx: ReturnType<typeof setup>) =>
        ctx.table.setSorting([{ desc: true, id: 'name' }]),
    ],
  ])('returns to the first page when %s', async (_, change) => {
    const ctx = await onPage(1, 45);

    change(ctx);
    await settle(ctx);

    expect(pageOf(ctx.table)).toEqual([0, 20]);
    ctx.dispose();
  });
});
