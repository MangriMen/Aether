import { createRoot, createSignal, flush } from 'solid-js';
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
        ctx.table.setSorting([{ desc: false, id: 'name' }]),
    ],
  ])('returns to the first page when %s', async (_, change) => {
    const ctx = await onPage(1, 45);

    change(ctx);
    await settle(ctx);

    expect(pageOf(ctx.table)).toEqual([0, 20]);
    ctx.dispose();
  });
});
