import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { JSX, ValidComponent } from '@solidjs/web';

import * as PaginationPrimitive from '@kobalte/core/pagination';
import IconMdiChevronLeft from '~icons/mdi/chevron-left';
import IconMdiChevronRight from '~icons/mdi/chevron-right';
import IconMdiDotsHorizontal from '~icons/mdi/dots-horizontal';
import { omit } from 'solid-js';

import { cn } from '@/shared/utils';

import { buttonVariants } from './Button';
import { useUiKitLabels } from './UiKitLabels';

const PaginationItems = PaginationPrimitive.Items;

type PaginationRootProps<T extends ValidComponent = 'nav'> =
  PaginationPrimitive.PaginationRootProps<T> & { class?: string | undefined };

const Pagination = <T extends ValidComponent = 'nav'>(
  props: PolymorphicProps<T, PaginationRootProps<T>>,
) => {
  const others = omit(props as PaginationRootProps, 'class');
  return (
    <PaginationPrimitive.Root
      class={cn('*:gap-1 *:flex *:flex-row *:items-center', props.class)}
      {...others}
    />
  );
};

type PaginationItemProps<T extends ValidComponent = 'button'> =
  PaginationPrimitive.PaginationItemProps<T> & { class?: string | undefined };

const PaginationItem = <T extends ValidComponent = 'button'>(
  props: PolymorphicProps<T, PaginationItemProps<T>>,
) => {
  const others = omit(props as PaginationItemProps, 'class');
  return (
    <PaginationPrimitive.Item
      class={cn(
        buttonVariants({
          variant: 'ghost',
        }),
        `
          size-9 p-0
          data-current:bg-secondary/secondary
          border
        `,
        props.class,
      )}
      {...others}
    />
  );
};

type PaginationEllipsisProps<T extends ValidComponent = 'div'> =
  PaginationPrimitive.PaginationEllipsisProps<T> & {
    class?: string | undefined;
  };

const PaginationEllipsis = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, PaginationEllipsisProps<T>>,
) => {
  const others = omit(props as PaginationEllipsisProps, 'class');

  const labels = useUiKitLabels();

  return (
    <PaginationPrimitive.Ellipsis
      class={cn('size-9 flex items-center justify-center', props.class)}
      {...others}
    >
      <IconMdiDotsHorizontal class='size-4' />
      <span class='sr-only'>{labels.morePages}</span>
    </PaginationPrimitive.Ellipsis>
  );
};

type PaginationPreviousProps<T extends ValidComponent = 'button'> =
  PaginationPrimitive.PaginationPreviousProps<T> & {
    class?: string | undefined;
    children?: JSX.Element;
  };

const PaginationPrevious = <T extends ValidComponent = 'button'>(
  props: PolymorphicProps<T, PaginationPreviousProps<T>>,
) => {
  const others = omit(props as PaginationPreviousProps, 'class', 'children');

  const labels = useUiKitLabels();

  return (
    <PaginationPrimitive.Previous
      class={cn(
        buttonVariants({
          variant: 'ghost',
        }),
        'size-9 gap-1 p-0',
        props.class,
      )}
      {...others}
    >
      {props.children ?? (
        <>
          <IconMdiChevronLeft class='size-4' />
          <span class='sr-only'>{labels.previous}</span>
        </>
      )}
    </PaginationPrimitive.Previous>
  );
};

type PaginationNextProps<T extends ValidComponent = 'button'> =
  PaginationPrimitive.PaginationNextProps<T> & {
    class?: string | undefined;
    children?: JSX.Element;
  };

const PaginationNext = <T extends ValidComponent = 'button'>(
  props: PolymorphicProps<T, PaginationNextProps<T>>,
) => {
  const others = omit(props as PaginationNextProps, 'class', 'children');

  const labels = useUiKitLabels();

  return (
    <PaginationPrimitive.Next
      class={cn(
        buttonVariants({
          variant: 'ghost',
        }),
        'size-9 gap-1 p-0',
        props.class,
      )}
      {...others}
    >
      {props.children ?? (
        <>
          <span class='sr-only'>{labels.next}</span>
          <IconMdiChevronRight class='size-4' />
        </>
      )}
    </PaginationPrimitive.Next>
  );
};

export type { PaginationRootProps };

export {
  Pagination,
  PaginationItems,
  PaginationItem,
  PaginationEllipsis,
  PaginationPrevious,
  PaginationNext,
};
