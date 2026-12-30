import type { RowData, TableFeatures } from '@tanstack/table-core';

declare module '@tanstack/table-core' {
  /* oxlint-disable @typescript-eslint/no-unused-vars */
  interface ColumnMeta<
    TFeatures extends TableFeatures,
    TData extends RowData,
    TValue,
  > {
    stretch?: boolean;
    center?: boolean;
    /** For every cell of the column, its header included. */
    class?: string;
  }
  /* oxlint-enable @typescript-eslint/no-unused-vars */
}
