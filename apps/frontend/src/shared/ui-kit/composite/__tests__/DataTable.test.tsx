import type { JSX } from '@solidjs/web';
import type { ColumnDef } from '@tanstack/table-core';

import { render } from '@solidjs/web';
import { createSignal, flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { AppTableFeatures } from '../../model/tableFeatures';

import { DataTable } from '../DataTable';

type Item = { name: string; size: string };

let dispose: (() => void) | undefined;

const mount = (ui: () => JSX.Element) => {
  dispose = render(ui, document.body);
};

const headerCells = () => [...document.querySelectorAll('thead tr > *')];

const headerTexts = () => headerCells().map((cell) => cell.textContent);

const bodyRows = () => [...document.querySelectorAll('tbody tr')];

const rowTexts = () => bodyRows().map((row) => row.textContent);

const columns: ColumnDef<AppTableFeatures, Item>[] = [
  { accessorKey: 'name', header: 'Name' },
  { accessorKey: 'size', header: 'Size' },
];

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('DataTable', () => {
  it('should show skeleton rows while loading', () => {
    mount(() => <DataTable data={[]} columns={columns} isLoading />);

    expect(bodyRows()).toHaveLength(6);
    expect(document.querySelectorAll('tbody [data-animate]')).toHaveLength(12);
  });

  it('should show the placeholder when there are no rows', () => {
    const [placeholder, setPlaceholder] = createSignal<string>();
    mount(() => (
      <DataTable
        data={[]}
        columns={columns}
        noContentPlaceholder={placeholder()}
      />
    ));

    expect(rowTexts()).toEqual(['No data to display']);

    setPlaceholder('Nothing installed');
    flush();

    expect(rowTexts()).toEqual(['Nothing installed']);
  });

  it('should follow new data without building the table again', () => {
    const header = vi.fn(() => 'Name');
    const ownColumns: ColumnDef<AppTableFeatures, Item>[] = [
      { accessorKey: 'name', header },
    ];
    const [data, setData] = createSignal<Item[]>([{ name: 'one', size: '1' }]);
    mount(() => <DataTable data={data()} columns={ownColumns} />);
    const [cell] = headerCells();

    setData([
      { name: 'two', size: '2' },
      { name: 'three', size: '3' },
    ]);
    flush();

    expect(rowTexts()).toEqual(['two', 'three']);
    expect(headerCells()[0]).toBe(cell);
    expect(header).toHaveBeenCalledOnce();
  });

  it('should put the header bar over the columns after the given one', () => {
    const [selected, setSelected] = createSignal(0);
    mount(() => (
      <DataTable
        data={[{ name: 'one', size: '1' }]}
        columns={columns}
        // A new object after every change, as the callers pass it.
        headerBar={{
          afterColumn: 'name',
          show: selected() > 0,
          content: () => <span>{selected()} selected</span>,
        }}
      />
    ));
    const [kept] = headerCells();

    expect(headerTexts()).toEqual(['Name', 'Size']);

    setSelected(1);
    flush();

    expect(headerTexts()).toEqual(['Name', '1 selected']);
    expect(headerCells()[0]).toBe(kept);

    setSelected(0);
    flush();

    expect(headerTexts()).toEqual(['Name', 'Size']);
    expect(headerCells()[0]).toBe(kept);
  });
});
