import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { JSX, ValidComponent } from '@solidjs/web';
import type { VirtualItem } from '@tanstack/virtual-core';
import type { Component } from 'solid-js';

import * as SelectPrimitive from '@kobalte/core/select';
import { Dynamic } from '@solidjs/web';
import IconMdiCheck from '~icons/mdi/check';
import { cva } from 'class-variance-authority';
import { Show, For, omit, untrack } from 'solid-js';

import { cn, isNil } from '@/shared/utils';

import type { CollectionAccessor } from '../model/collection';

import { createVirtualizer } from '../lib/createVirtualizer';

const Select = SelectPrimitive.Root;
const SelectValue = SelectPrimitive.Value;
const SelectHiddenSelect = SelectPrimitive.HiddenSelect;

type SelectRootProps<
  Option,
  OptGroup,
  T extends ValidComponent = 'div',
> = SelectPrimitive.SelectRootProps<Option, OptGroup, T> & {
  class?: string | undefined;
  children?: JSX.Element;
};

type SelectTriggerProps<T extends ValidComponent = 'button'> =
  SelectPrimitive.SelectTriggerProps<T> & {
    class?: string | undefined;
    children?: JSX.Element;
  };

const SelectTrigger = <T extends ValidComponent = 'button'>(
  props: PolymorphicProps<T, SelectTriggerProps<T>>,
) => {
  const others = omit(props as SelectTriggerProps, 'class', 'children');
  return (
    <SelectPrimitive.Trigger
      class={cn(
        `
          h-9 rounded-md bg-secondary/card px-3 py-2 text-sm
          placeholder:text-muted-foreground
          focus:ring-ring
          enabled:hover:bg-secondary/hover
          data-invalid:border-destructive
          flex w-full items-center justify-between border
          focus:ring-2 focus:outline-none focus:ring-inset
          disabled:cursor-not-allowed disabled:opacity-50
        `,
        props.class,
      )}
      {...others}
    >
      {props.children}
      <SelectPrimitive.Icon
        as='svg'
        xmlns='http://www.w3.org/2000/svg'
        viewBox='0 0 24 24'
        fill='none'
        stroke='currentColor'
        stroke-width='2'
        stroke-linecap='round'
        stroke-linejoin='round'
        class='
          size-4 shrink-0 opacity-50 transition-transform duration-200 ease-out
          data-expanded:-rotate-180
        '
      >
        <path d='M6 9l6 6l6 -6' />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
};

type SelectContentProps<T extends ValidComponent = 'div'> =
  SelectPrimitive.SelectContentProps<T> & { class?: string | undefined };

type SelectVirtualizedItemComponentProps<Option> =
  SelectPrimitive.SelectRootItemComponentProps<Option> & {
    style: JSX.CSSProperties;
  };

type NonVirtualizedSelectProps = {
  virtualized?: false;
  options?: never;
  optionValue?: never;
  itemComponent?: never;
};

type VirtualizedSelectProps<Option, OptGroup> = Pick<
  SelectPrimitive.SelectRootOptions<Option, OptGroup>,
  'optionValue'
> & {
  options: Array<Option>;
  itemComponent?: Component<SelectVirtualizedItemComponentProps<Option>>;
};

type VirtualizedSelectContentProps<Option, OptGroup> = {
  virtualized: true;
} & VirtualizedSelectProps<Option, OptGroup>;

type SelectContentVirtualizedProps<
  Option,
  OptGroup,
  T extends ValidComponent = 'div',
> = SelectContentProps<T> &
  (NonVirtualizedSelectProps | VirtualizedSelectContentProps<Option, OptGroup>);

const SelectContent = <Option, OptGroup, T extends ValidComponent = 'div'>(
  props: PolymorphicProps<
    T,
    SelectContentVirtualizedProps<Option, OptGroup, T>
  >,
) => {
  const others = omit(
    props as SelectContentVirtualizedProps<Option, OptGroup, T>,
    'virtualized',
    'options',
    'optionValue',
    'itemComponent',
    'class',
  );

  const context = SelectPrimitive.useSelectContext();

  // Kobalte leaves Tab to the browser, and the list is at the end of the page: the focus
  // would drop out of it, and then behind a modal dialog.
  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Tab') {
      return;
    }

    e.preventDefault();
    context.triggerRef()?.focus();
    context.close();
  };

  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        onKeyDown={handleKeyDown}
        class={cn(
          `
            min-w-32 animate-content-hide rounded-md bg-popover/hard
            text-popover-foreground shadow-lg
            data-expanded:animate-content-show
            relative z-50 origin-(--kb-select-content-transform-origin)
            overflow-hidden border
          `,
          // No taller than the room by the button; the list scrolls inside.
          {
            'flex max-h-(--kb-popper-content-available-height) flex-col':
              !props.virtualized,
          },
          props.class,
          { 'py-1': props.virtualized },
        )}
        {...(others as SelectContentProps)}
      >
        <Show
          when={props.virtualized && !!props.options}
          fallback={
            <SelectPrimitive.Listbox class='m-0 p-1 min-h-0 overflow-y-auto outline-none' />
          }
        >
          <SelectListboxVirtualized
            class='px-1 min-h-0 max-h-full'
            options={props.options ?? []}
            optionValue={props.optionValue}
            itemComponent={props.itemComponent}
          />
        </Show>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
};

type SelectListboxProps<
  Option,
  OptGroup = never,
  T extends ValidComponent = 'ul',
> = SelectPrimitive.SelectListboxProps<Option, OptGroup, T> & {
  class?: string | undefined;
  style?: JSX.CSSProperties;
};

type SelectListboxVirtualizedProps<
  Option,
  OptGroup = never,
  T extends ValidComponent = 'ul',
> = SelectListboxProps<Option, OptGroup, T> &
  VirtualizedSelectProps<Option, OptGroup>;

const SelectListboxVirtualized = <
  Option,
  OptGroup = never,
  T extends ValidComponent = 'ul',
>(
  props: PolymorphicProps<
    T,
    SelectListboxVirtualizedProps<Option, OptGroup, T>
  >,
) => {
  // oxlint-disable-next-line no-unassigned-vars
  let listboxRef: HTMLUListElement | undefined;

  let firstOpen = true;

  const getOptionValue = (option: Option | undefined) => {
    if (!option) {
      return String(option);
    }

    const optionValue = props.optionValue ?? null;

    if (isNil(optionValue)) {
      return String(option);
    }

    // Kobalte keys its options by `Exclude<Option, null>`, which TS does not see in a narrowed generic.
    const present = option as Exclude<Option, null>;

    return String(
      typeof optionValue === 'function'
        ? optionValue(present)
        : present[optionValue],
    );
  };

  const virtualizer = createVirtualizer({
    get count() {
      return props.options.length;
    },
    overscan: 5,
    getScrollElement: () => listboxRef ?? null,
    getItemKey: (index: number) => getOptionValue(props.options[index]),
    estimateSize: () => 32,
  });

  // Kobalte calls it from an effect: the options are read once, where they are now.
  const scrollToItem = (key: string) => {
    const index = untrack(() =>
      props.options.findIndex(
        (option: Option) => getOptionValue(option) === key,
      ),
    );

    if (index === -1) {
      return;
    }

    if (index === 0 && firstOpen) {
      virtualizer.scrollToOffset(-100, { align: 'start' });
      firstOpen = false;
      return;
    }

    virtualizer.scrollToIndex(index);
  };

  const getItemStyle = (virtualRow: VirtualItem): JSX.CSSProperties => ({
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: `${virtualRow.size}px`,
    transform: `translateY(${virtualRow.start}px)`,
  });

  // A row is reconciled by index, so the same row object takes another key and position when the
  // options change: everything read from it stays in JSX, where it follows.
  const renderVirtualItem = (
    items: CollectionAccessor<Option>,
    virtualRow: VirtualItem,
  ) => {
    const item = () =>
      typeof virtualRow.key === 'string'
        ? items().getItem(virtualRow.key)
        : undefined;

    return (
      <Show when={item()}>
        {(node) => (
          <Show
            when={props.itemComponent}
            fallback={
              <SelectItem item={node()} style={getItemStyle(virtualRow)}>
                {getOptionValue(node().rawValue)}
              </SelectItem>
            }
          >
            {(Row) => (
              <Dynamic
                component={Row()}
                item={node()}
                style={getItemStyle(virtualRow)}
              />
            )}
          </Show>
        )}
      </Show>
    );
  };

  return (
    <SelectPrimitive.Listbox
      class={cn('overflow-x-hidden overflow-y-auto outline-none', props.class)}
      ref={listboxRef}
      scrollToItem={scrollToItem}
    >
      {(items) => (
        <div
          style={{
            height: `${virtualizer.getTotalSize()}px`,
            width: '100%',
            position: 'relative',
          }}
        >
          <For each={virtualizer.getVirtualItems()}>
            {(virtualRow) => renderVirtualItem(items, virtualRow)}
          </For>
        </div>
      )}
    </SelectPrimitive.Listbox>
  );
};

type SelectItemProps<T extends ValidComponent = 'li'> =
  SelectPrimitive.SelectItemProps<T> & {
    class?: string | undefined;
    children?: JSX.Element;
  };

const SelectItem = <T extends ValidComponent = 'li'>(
  props: PolymorphicProps<T, SelectItemProps<T>>,
) => {
  const others = omit(props as SelectItemProps, 'class', 'children');
  return (
    <SelectPrimitive.Item
      class={cn(
        `
          group mt-0 rounded-sm py-1.5 pr-2 pl-3 text-sm
          in-aria-multiselectable:pl-8
          hover:bg-secondary/hover hover:text-foreground
          focus:bg-secondary/control focus:text-foreground
          relative flex w-full cursor-default items-center outline-none
          select-none
          data-disabled:pointer-events-none data-disabled:opacity-50
        `,
        props.class,
      )}
      {...others}
    >
      {/* One choice is marked as Windows marks it. */}
      <SelectPrimitive.ItemIndicator
        class='
          absolute inset-y-0 left-0 flex items-center
          in-aria-multiselectable:hidden
        '
      >
        <span class='h-4 w-0.75 rounded-full bg-indicator' />
      </SelectPrimitive.ItemIndicator>
      {/* Several have a box each, empty ones too: it says more can be ticked.
          Only drawn, as a control cannot sit inside an option. */}
      <span
        aria-hidden='true'
        class='
          left-2 size-4 rounded-sm border-border-dynamic/15 bg-secondary/control
          group-data-selected:bg-primary
          group-data-selected:text-primary-foreground
          absolute hidden items-center justify-center border
          group-data-selected:border-none group-data-selected:brightness-110
          in-aria-multiselectable:flex
        '
      >
        <SelectPrimitive.ItemIndicator>
          <IconMdiCheck class='size-4' />
        </SelectPrimitive.ItemIndicator>
      </span>
      {/* The whole row, so that a custom item can put something at its end. */}
      <SelectPrimitive.ItemLabel class='min-w-0 flex-1'>
        {props.children}
      </SelectPrimitive.ItemLabel>
    </SelectPrimitive.Item>
  );
};

const labelVariants = cva(
  `
    text-sm font-medium leading-none
    peer-disabled:cursor-not-allowed peer-disabled:opacity-70
  `,
  {
    variants: {
      variant: {
        label: 'data-invalid:text-destructive-soft-foreground',
        description: 'font-normal text-muted-foreground',
        error: 'text-destructive-soft-foreground',
      },
    },
    defaultVariants: {
      variant: 'label',
    },
  },
);

type SelectErrorMessageProps<T extends ValidComponent = 'div'> =
  SelectPrimitive.SelectErrorMessageProps<T> & {
    class?: string | undefined;
    children?: JSX.Element;
  };

const SelectErrorMessage = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, SelectErrorMessageProps<T>>,
) => {
  const others = omit(props as SelectErrorMessageProps, 'class');

  return (
    <SelectPrimitive.ErrorMessage
      class={cn(labelVariants({ variant: 'error' }), props.class)}
      {...others}
    />
  );
};

export type {
  SelectRootProps,
  SelectTriggerProps,
  SelectContentProps,
  SelectItemProps,
  SelectErrorMessageProps,
};

export {
  Select,
  SelectValue,
  SelectHiddenSelect,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectErrorMessage,
};
