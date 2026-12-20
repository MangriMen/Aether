import type { Component } from 'solid-js';

import { createMemo, omit } from 'solid-js';

import type { PartialBy } from '@/shared/utils';

import type { PaginationRootProps } from '../primitives/Pagination';

import {
  Pagination,
  PaginationEllipsis,
  PaginationItem,
  PaginationItems,
  PaginationNext,
  PaginationPrevious,
} from '../primitives/Pagination';

export type CombinedPaginationProps = PartialBy<
  PaginationRootProps<'div'>,
  'itemComponent' | 'ellipsisComponent'
>;

export const CombinedPagination: Component<CombinedPaginationProps> = (
  props,
) => {
  const others = omit(props, 'itemComponent', 'ellipsisComponent');

  const itemComponent = createMemo(
    () =>
      props.itemComponent ??
      ((props: { page: number }) => (
        <PaginationItem page={props.page}>{props.page}</PaginationItem>
      )),
  );

  const ellipsisComponent = createMemo(
    () => props.ellipsisComponent ?? (() => <PaginationEllipsis />),
  );

  return (
    <Pagination
      itemComponent={itemComponent()}
      ellipsisComponent={ellipsisComponent()}
      {...others}
    >
      <PaginationPrevious />
      <PaginationItems />
      <PaginationNext />
    </Pagination>
  );
};
