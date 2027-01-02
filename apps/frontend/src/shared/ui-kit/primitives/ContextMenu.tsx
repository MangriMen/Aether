import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ComponentProps, JSX, ValidComponent } from '@solidjs/web';
import type { Component } from 'solid-js';

import * as ContextMenuPrimitive from '@kobalte/core/context-menu';
import IconMdiCheck from '~icons/mdi/check';
import IconMdiChevronRight from '~icons/mdi/chevron-right';
import IconMdiCircle from '~icons/mdi/circle';
import { omit } from 'solid-js';

import { cn } from '@/shared/utils';

// Kobalte opens the menu with the focus on the menu itself, however it was asked for. From
// the keyboard that shows nothing to act on. Only one context menu opens at a time.
let isAskedByKeyboard = false;

// A `contextmenu` is a pointer event. The mouse asks with its right button, a finger and a pen
// say what they are.
const trackHowAsked = (e: MouseEvent) => {
  const { button, pointerType } = e as PointerEvent;
  isAskedByKeyboard =
    button !== 2 && pointerType !== 'touch' && pointerType !== 'pen';
};

type ContextMenuTriggerProps<T extends ValidComponent = 'div'> =
  ContextMenuPrimitive.ContextMenuTriggerProps<T> & {
    /** Taken by the menu itself, to tell the keyboard from the mouse. */
    onContextMenu?: never;
  };

const ContextMenuTrigger = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, ContextMenuTriggerProps<T>>,
) => (
  <ContextMenuPrimitive.Trigger
    {...(props as ContextMenuPrimitive.ContextMenuTriggerProps)}
    onContextMenu={trackHowAsked}
  />
);

const focusFirstItem = (e: FocusEvent & { currentTarget: HTMLElement }) => {
  const menu = e.currentTarget;

  if (!isAskedByKeyboard || e.target !== menu) {
    return;
  }

  isAskedByKeyboard = false;

  // A task later: Kobalte focuses the menu once more, from a timer set as it was mounted.
  setTimeout(() =>
    menu
      .querySelector<HTMLElement>('[role^="menuitem"]:not([data-disabled])')
      ?.focus(),
  );
};

const ContextMenuPortal = ContextMenuPrimitive.Portal;
const ContextMenuSub = ContextMenuPrimitive.Sub;
const ContextMenuGroup = ContextMenuPrimitive.Group;
const ContextMenuRadioGroup = ContextMenuPrimitive.RadioGroup;

const ContextMenu: Component<ContextMenuPrimitive.ContextMenuRootProps> = (
  props,
) => {
  return <ContextMenuPrimitive.Root gutter={4} {...props} />;
};

type ContextMenuContentProps<T extends ValidComponent = 'div'> =
  ContextMenuPrimitive.ContextMenuContentProps<T> & {
    class?: string | undefined;
  };

const ContextMenuContent = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, ContextMenuContentProps<T>>,
) => {
  const others = omit(props as ContextMenuContentProps, 'class');
  return (
    <ContextMenuPrimitive.Portal>
      <ContextMenuPrimitive.Content
        onFocusIn={focusFirstItem}
        class={cn(
          `
            min-w-32 rounded-md bg-popover p-1 text-popover-foreground shadow-md
            animate-in z-50 max-h-(--kb-popper-content-available-height)
            origin-(--kb-menu-content-transform-origin) overflow-x-hidden
            overflow-y-auto border outline-none
          `,
          props.class,
        )}
        {...others}
      />
    </ContextMenuPrimitive.Portal>
  );
};

type ContextMenuItemProps<T extends ValidComponent = 'div'> = Omit<
  ContextMenuPrimitive.ContextMenuItemProps<T>,
  'onClick'
> & {
  /** Menu items are activated by `onSelect`: `onClick` misses the keyboard. */
  onClick?: never;
  class?: string | undefined;
  /** For an item that stops or removes something: it turns red under the pointer. */
  variant?: 'destructive';
};

const ContextMenuItem = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, ContextMenuItemProps<T>>,
) => {
  const others = omit(props as ContextMenuItemProps, 'class', 'variant');
  return (
    <ContextMenuPrimitive.Item
      class={cn(
        `
          rounded-sm px-2 py-1.5 text-sm
          focus:bg-secondary/control focus:text-secondary-foreground
          relative flex cursor-default items-center transition-colors
          outline-none select-none
          data-disabled:pointer-events-none data-disabled:opacity-50
        `,
        {
          'hover:bg-destructive! hover:text-destructive-foreground':
            (props as ContextMenuItemProps).variant === 'destructive',
        },
        props.class,
      )}
      {...others}
    />
  );
};

const ContextMenuShortcut: Component<ComponentProps<'span'>> = (props) => {
  const others = omit(props, 'class');
  return (
    <span
      class={cn('text-xs tracking-widest ml-auto opacity-60', props.class)}
      {...others}
    />
  );
};

type ContextMenuSeparatorProps<T extends ValidComponent = 'hr'> =
  ContextMenuPrimitive.ContextMenuSeparatorProps<T> & {
    class?: string | undefined;
  };

const ContextMenuSeparator = <T extends ValidComponent = 'hr'>(
  props: PolymorphicProps<T, ContextMenuSeparatorProps<T>>,
) => {
  const others = omit(props as ContextMenuSeparatorProps, 'class');
  return (
    <ContextMenuPrimitive.Separator
      class={cn('-mx-1 my-1 bg-border h-px', props.class)}
      {...others}
    />
  );
};

type ContextMenuSubTriggerProps<T extends ValidComponent = 'div'> =
  ContextMenuPrimitive.ContextMenuSubTriggerProps<T> & {
    class?: string | undefined;
    children?: JSX.Element;
  };

const ContextMenuSubTrigger = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, ContextMenuSubTriggerProps<T>>,
) => {
  const others = omit(props as ContextMenuSubTriggerProps, 'class', 'children');
  return (
    <ContextMenuPrimitive.SubTrigger
      class={cn(
        `
          rounded-sm px-2 py-1.5 text-sm
          focus:bg-secondary/control
          data-expanded:bg-secondary/active
          flex cursor-default items-center outline-none select-none
          data-disabled:pointer-events-none data-disabled:opacity-50
        `,
        props.class,
      )}
      {...others}
    >
      {props.children}
      <IconMdiChevronRight class='size-4 ml-auto' />
    </ContextMenuPrimitive.SubTrigger>
  );
};

type ContextMenuSubContentProps<T extends ValidComponent = 'div'> =
  ContextMenuPrimitive.ContextMenuSubContentProps<T> & {
    class?: string | undefined;
  };

const ContextMenuSubContent = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, ContextMenuSubContentProps<T>>,
) => {
  const others = omit(props as ContextMenuSubContentProps, 'class');
  return (
    <ContextMenuPrimitive.SubContent
      class={cn(
        `
          min-w-32 rounded-md bg-popover p-1 text-popover-foreground shadow-md
          animate-in z-50 origin-(--kb-menu-content-transform-origin)
          max-h-(--kb-popper-content-available-height) overflow-x-hidden
          overflow-y-auto border outline-none
        `,
        props.class,
      )}
      {...others}
    />
  );
};

type ContextMenuCheckboxItemProps<T extends ValidComponent = 'div'> = Omit<
  ContextMenuPrimitive.ContextMenuCheckboxItemProps<T>,
  'onClick'
> & {
  /** Menu items are activated by `onSelect`: `onClick` misses the keyboard. */
  onClick?: never;
  class?: string | undefined;
  children?: JSX.Element;
};

const ContextMenuCheckboxItem = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, ContextMenuCheckboxItemProps<T>>,
) => {
  const others = omit(
    props as ContextMenuCheckboxItemProps,
    'class',
    'children',
  );
  return (
    <ContextMenuPrimitive.CheckboxItem
      class={cn(
        `
          rounded-sm py-1.5 pr-2 pl-8 text-sm
          focus:bg-secondary/control focus:text-secondary-foreground
          relative flex cursor-default items-center transition-colors
          outline-none select-none
          data-disabled:pointer-events-none data-disabled:opacity-50
        `,
        props.class,
      )}
      {...others}
    >
      <span class='left-2 size-3.5 absolute flex items-center justify-center'>
        <ContextMenuPrimitive.ItemIndicator>
          <IconMdiCheck class='size-4' />
        </ContextMenuPrimitive.ItemIndicator>
      </span>
      {props.children}
    </ContextMenuPrimitive.CheckboxItem>
  );
};

type ContextMenuGroupLabelProps<T extends ValidComponent = 'span'> =
  ContextMenuPrimitive.ContextMenuGroupLabelProps<T> & {
    class?: string | undefined;
  };

const ContextMenuGroupLabel = <T extends ValidComponent = 'span'>(
  props: PolymorphicProps<T, ContextMenuGroupLabelProps<T>>,
) => {
  const others = omit(props as ContextMenuGroupLabelProps, 'class');
  return (
    <ContextMenuPrimitive.GroupLabel
      class={cn('px-2 py-1.5 text-sm font-semibold', props.class)}
      {...others}
    />
  );
};

type ContextMenuRadioItemProps<T extends ValidComponent = 'div'> = Omit<
  ContextMenuPrimitive.ContextMenuRadioItemProps<T>,
  'onClick'
> & {
  /** Menu items are activated by `onSelect`: `onClick` misses the keyboard. */
  onClick?: never;
  class?: string | undefined;
  children?: JSX.Element;
};

const ContextMenuRadioItem = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, ContextMenuRadioItemProps<T>>,
) => {
  const others = omit(props as ContextMenuRadioItemProps, 'class', 'children');
  return (
    <ContextMenuPrimitive.RadioItem
      class={cn(
        `
          rounded-sm py-1.5 pr-2 pl-8 text-sm
          focus:bg-secondary/control focus:text-secondary-foreground
          relative flex cursor-default items-center transition-colors
          outline-none select-none
          data-disabled:pointer-events-none data-disabled:opacity-50
        `,
        props.class,
      )}
      {...others}
    >
      <span class='left-2 size-3.5 absolute flex items-center justify-center'>
        <ContextMenuPrimitive.ItemIndicator>
          <IconMdiCircle class='size-2' />
        </ContextMenuPrimitive.ItemIndicator>
      </span>
      {props.children}
    </ContextMenuPrimitive.RadioItem>
  );
};

export {
  ContextMenu,
  ContextMenuTrigger,
  ContextMenuPortal,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuShortcut,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubTrigger,
  ContextMenuSubContent,
  ContextMenuCheckboxItem,
  ContextMenuGroup,
  ContextMenuGroupLabel,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
};
