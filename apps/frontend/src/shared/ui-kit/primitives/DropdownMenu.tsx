import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ComponentProps, JSX, ValidComponent } from '@solidjs/web';
import type { Component } from 'solid-js';

import * as DropdownMenuPrimitive from '@kobalte/core/dropdown-menu';
import { splitProps } from 'solid-js';

import { cn } from '@/shared/utils';

const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger;
const DropdownMenuPortal = DropdownMenuPrimitive.Portal;
const DropdownMenuSub = DropdownMenuPrimitive.Sub;
const DropdownMenuGroup = DropdownMenuPrimitive.Group;
const DropdownMenuRadioGroup = DropdownMenuPrimitive.RadioGroup;

const DropdownMenu: Component<DropdownMenuPrimitive.DropdownMenuRootProps> = (
  props,
) => {
  return <DropdownMenuPrimitive.Root gutter={4} {...props} />;
};

type DropdownMenuContentProps<T extends ValidComponent = 'div'> =
  DropdownMenuPrimitive.DropdownMenuContentProps<T> & {
    class?: string | undefined;
  };

const DropdownMenuContent = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, DropdownMenuContentProps<T>>,
) => {
  const [, rest] = splitProps(props as DropdownMenuContentProps, ['class']);
  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        class={cn(
          `
            min-w-32 animate-content-hide rounded-md bg-popover p-1
            text-popover-foreground shadow-md
            data-expanded:animate-content-show
            z-50 origin-(--kb-menu-content-transform-origin) overflow-hidden
            border
          `,
          props.class,
        )}
        {...rest}
      />
    </DropdownMenuPrimitive.Portal>
  );
};

type DropdownMenuItemProps<T extends ValidComponent = 'div'> = Omit<
  DropdownMenuPrimitive.DropdownMenuItemProps<T>,
  'onClick'
> & {
  /** Menu items are activated by `onSelect`: `onClick` misses the keyboard. */
  onClick?: never;
  class?: string | undefined;
};

const DropdownMenuItem = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, DropdownMenuItemProps<T>>,
) => {
  const [, rest] = splitProps(props as DropdownMenuItemProps, ['class']);
  return (
    <DropdownMenuPrimitive.Item
      class={cn(
        `
          gap-2 rounded-sm px-2 py-1.5 text-sm
          focus:bg-secondary/control focus:text-foreground
          relative flex cursor-default items-center transition-colors
          outline-none select-none
          data-disabled:pointer-events-none data-disabled:opacity-50
        `,
        props.class,
      )}
      {...rest}
    />
  );
};

const DropdownMenuShortcut: Component<ComponentProps<'span'>> = (props) => {
  const [, rest] = splitProps(props, ['class']);
  return (
    <span
      class={cn('text-xs tracking-widest ml-auto opacity-60', props.class)}
      {...rest}
    />
  );
};

const DropdownMenuLabel: Component<
  ComponentProps<'div'> & { inset?: boolean }
> = (props) => {
  const [, rest] = splitProps(props, ['class', 'inset']);
  return (
    <div
      class={cn(
        'px-2 py-1.5 text-sm font-semibold',
        props.inset && 'pl-8',
        props.class,
      )}
      {...rest}
    />
  );
};

type DropdownMenuSeparatorProps<T extends ValidComponent = 'hr'> =
  DropdownMenuPrimitive.DropdownMenuSeparatorProps<T> & {
    class?: string | undefined;
  };

const DropdownMenuSeparator = <T extends ValidComponent = 'hr'>(
  props: PolymorphicProps<T, DropdownMenuSeparatorProps<T>>,
) => {
  const [, rest] = splitProps(props as DropdownMenuSeparatorProps, ['class']);
  return (
    <DropdownMenuPrimitive.Separator
      class={cn('-mx-1 my-1 bg-border h-px', props.class)}
      {...rest}
    />
  );
};

type DropdownMenuSubTriggerProps<T extends ValidComponent = 'div'> =
  DropdownMenuPrimitive.DropdownMenuSubTriggerProps<T> & {
    class?: string | undefined;
    children?: JSX.Element;
  };

const DropdownMenuSubTrigger = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, DropdownMenuSubTriggerProps<T>>,
) => {
  const [, rest] = splitProps(props as DropdownMenuSubTriggerProps, [
    'class',
    'children',
  ]);
  return (
    <DropdownMenuPrimitive.SubTrigger
      class={cn(
        `
          rounded-sm px-2 py-1.5 text-sm
          focus:bg-secondary/control
          data-[state=open]:bg-secondary/secondary
          flex cursor-default items-center outline-none select-none
        `,
        props.class,
      )}
      {...rest}
    >
      {props.children}
      <svg
        xmlns='http://www.w3.org/2000/svg'
        viewBox='0 0 24 24'
        fill='none'
        stroke='currentColor'
        stroke-width='2'
        stroke-linecap='round'
        stroke-linejoin='round'
        class='size-4 ml-auto'
      >
        <path d='M9 6l6 6l-6 6' />
      </svg>
    </DropdownMenuPrimitive.SubTrigger>
  );
};

type DropdownMenuSubContentProps<T extends ValidComponent = 'div'> =
  DropdownMenuPrimitive.DropdownMenuSubContentProps<T> & {
    class?: string | undefined;
  };

const DropdownMenuSubContent = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, DropdownMenuSubContentProps<T>>,
) => {
  const [, rest] = splitProps(props as DropdownMenuSubContentProps, ['class']);
  return (
    <DropdownMenuPrimitive.SubContent
      class={cn(
        `
          min-w-32 rounded-md bg-popover p-1 text-popover-foreground shadow-md
          animate-in z-50 origin-(--kb-menu-content-transform-origin)
          overflow-hidden border
        `,
        props.class,
      )}
      {...rest}
    />
  );
};

type DropdownMenuCheckboxItemProps<T extends ValidComponent = 'div'> = Omit<
  DropdownMenuPrimitive.DropdownMenuCheckboxItemProps<T>,
  'onClick'
> & {
  /** Menu items are activated by `onSelect`: `onClick` misses the keyboard. */
  onClick?: never;
  class?: string | undefined;
  children?: JSX.Element;
};

const DropdownMenuCheckboxItem = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, DropdownMenuCheckboxItemProps<T>>,
) => {
  const [, rest] = splitProps(props as DropdownMenuCheckboxItemProps, [
    'class',
    'children',
  ]);
  return (
    <DropdownMenuPrimitive.CheckboxItem
      class={cn(
        `
          rounded-sm py-1.5 pr-2 pl-8 text-sm
          focus:bg-secondary/control focus:text-foreground
          relative flex cursor-default items-center transition-colors
          outline-none select-none
          data-disabled:pointer-events-none data-disabled:opacity-50
        `,
        props.class,
      )}
      {...rest}
    >
      <span class='left-2 size-3.5 absolute flex items-center justify-center'>
        <DropdownMenuPrimitive.ItemIndicator>
          <svg
            xmlns='http://www.w3.org/2000/svg'
            viewBox='0 0 24 24'
            fill='none'
            stroke='currentColor'
            stroke-width='2'
            stroke-linecap='round'
            stroke-linejoin='round'
            class='size-4'
          >
            <path d='M5 12l5 5l10 -10' />
          </svg>
        </DropdownMenuPrimitive.ItemIndicator>
      </span>
      {props.children}
    </DropdownMenuPrimitive.CheckboxItem>
  );
};

type DropdownMenuGroupLabelProps<T extends ValidComponent = 'span'> =
  DropdownMenuPrimitive.DropdownMenuGroupLabelProps<T> & {
    class?: string | undefined;
  };

const DropdownMenuGroupLabel = <T extends ValidComponent = 'span'>(
  props: PolymorphicProps<T, DropdownMenuGroupLabelProps<T>>,
) => {
  const [, rest] = splitProps(props as DropdownMenuGroupLabelProps, ['class']);
  return (
    <DropdownMenuPrimitive.GroupLabel
      class={cn('px-2 py-1.5 text-sm font-semibold', props.class)}
      {...rest}
    />
  );
};

type DropdownMenuRadioItemProps<T extends ValidComponent = 'div'> = Omit<
  DropdownMenuPrimitive.DropdownMenuRadioItemProps<T>,
  'onClick'
> & {
  /** Menu items are activated by `onSelect`: `onClick` misses the keyboard. */
  onClick?: never;
  class?: string | undefined;
  children?: JSX.Element;
};

const DropdownMenuRadioItem = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, DropdownMenuRadioItemProps<T>>,
) => {
  const [, rest] = splitProps(props as DropdownMenuRadioItemProps, [
    'class',
    'children',
  ]);
  return (
    <DropdownMenuPrimitive.RadioItem
      class={cn(
        `
          rounded-sm py-1.5 pr-2 pl-8 text-sm
          focus:bg-secondary/control focus:text-foreground
          relative flex cursor-default items-center transition-colors
          outline-none select-none
          data-disabled:pointer-events-none data-disabled:opacity-50
        `,
        props.class,
      )}
      {...rest}
    >
      <span class='left-2 size-3.5 absolute flex items-center justify-center'>
        <DropdownMenuPrimitive.ItemIndicator>
          <svg
            xmlns='http://www.w3.org/2000/svg'
            viewBox='0 0 24 24'
            fill='none'
            stroke='currentColor'
            stroke-width='2'
            stroke-linecap='round'
            stroke-linejoin='round'
            class='size-2 fill-current'
          >
            <path d='M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0' />
          </svg>
        </DropdownMenuPrimitive.ItemIndicator>
      </span>
      {props.children}
    </DropdownMenuPrimitive.RadioItem>
  );
};

export {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuPortal,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuShortcut,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  DropdownMenuCheckboxItem,
  DropdownMenuGroup,
  DropdownMenuGroupLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
};
