import type { JSX } from '@solidjs/web';

import { render } from '@solidjs/web';
/* eslint-disable solid/reactivity -- memos are read outside a tracked scope on purpose */
import { createColumnHelper } from '@tanstack/table-core';
import { createMemo, createRoot, createSignal, flush } from 'solid-js';
import { afterEach, describe, expect, it } from 'vitest';

import { FlexRender } from '../../composite/FlexRender';
import { appTableFeatures } from '../../model/tableFeatures';
import { createTable } from '../createTable';

interface Row {
  id: string;
  name: string;
}

const helper = createColumnHelper<typeof appTableFeatures, Row>();
const columns = helper.columns([
  helper.accessor('name', {
    id: 'name',
    header: () => 'Name',
    cell: (info) => `cell:${info.getValue()}`,
  }),
]);

const rows = (...names: string[]): Row[] =>
  names.map((name) => ({ id: name, name }));

// Solid 2 forbids writes inside the root body (an owned scope) and applies
// them on flush, so the tests build under a root and write outside it.
describe('createTable', () => {
  it('rebuilds the row model when the data signal changes', () => {
    const [data, setData] = createSignal(rows('a'));
    const { names, dispose } = createRoot((dispose) => {
      const table = createTable({
        features: appTableFeatures,
        columns,
        get data() {
          return data();
        },
      });
      const names = createMemo(() =>
        table.getRowModel().rows.map((row) => row.original.name),
      );
      return { names, dispose };
    });
    flush();

    expect(names()).toEqual(['a']);
    setData(rows('a', 'b'));
    flush();
    expect(names()).toEqual(['a', 'b']);
    dispose();
  });

  it('follows controlled state', () => {
    const [selection, setSelection] = createSignal({});
    const { selected, dispose } = createRoot((dispose) => {
      const table = createTable({
        features: appTableFeatures,
        columns,
        data: rows('a', 'b'),
        getRowId: (row) => row.id,
        get state() {
          return { rowSelection: selection() };
        },
      });
      const selected = createMemo(() =>
        table.getSelectedRowModel().rows.map((row) => row.id),
      );
      return { selected, dispose };
    });
    flush();

    expect(selected()).toEqual([]);
    setSelection({ b: true });
    flush();
    expect(selected()).toEqual(['b']);
    dispose();
  });

  it('notifies effects when the table state is set through its API', () => {
    const { table, selected, dispose } = createRoot((dispose) => {
      const table = createTable({
        features: appTableFeatures,
        columns,
        data: rows('a', 'b'),
        getRowId: (row) => row.id,
      });
      const selected = createMemo(() =>
        table.getSelectedRowModel().rows.map((row) => row.id),
      );
      return { table, selected, dispose };
    });
    flush();

    expect(selected()).toEqual([]);
    table.getRow('a').toggleSelected(true);
    flush();
    expect(selected()).toEqual(['a']);
    dispose();
  });
});

describe('FlexRender', () => {
  let dispose: (() => void) | undefined;
  afterEach(() => dispose?.());

  it('renders headers and cells through the column definition', () => {
    const host = document.createElement('div');
    dispose = render(() => {
      const table = createTable({
        features: appTableFeatures,
        columns,
        data: rows('a'),
      });
      const header = table.getHeaderGroups()[0]!.headers[0]!;
      const cell = table.getRowModel().rows[0]!.getAllCells()[0]!;
      return (
        <>
          <span data-testid='header'>
            <FlexRender header={header} />
          </span>
          <span data-testid='cell'>
            <FlexRender cell={cell} />
          </span>
        </>
      ) as JSX.Element;
    }, host);

    expect(host.querySelector('[data-testid=header]')?.textContent).toBe(
      'Name',
    );
    expect(host.querySelector('[data-testid=cell]')?.textContent).toBe(
      'cell:a',
    );
  });
});
