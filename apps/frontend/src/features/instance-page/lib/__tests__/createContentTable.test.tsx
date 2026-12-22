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
