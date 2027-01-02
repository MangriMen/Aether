import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';
import type { Component } from 'solid-js';

import * as PopoverPrimitive from '@kobalte/core/popover';
import { omit } from 'solid-js';

import { cn } from '@/shared/utils';

const PopoverTrigger = PopoverPrimitive.Trigger;

const Popover: Component<PopoverPrimitive.PopoverRootProps> = (props) => {
  return <PopoverPrimitive.Root gutter={4} {...props} />;
};

type PopoverContentProps<T extends ValidComponent = 'div'> =
  PopoverPrimitive.PopoverContentProps<T> & { class?: string | undefined };

const TABBABLE = 'a[href], button, input, select, textarea, [tabindex]';

/** Whether this Tab would take the focus past the first or the last stop of the content. */
const isTabOut = (e: KeyboardEvent, content: Element) => {
  const stops = [...content.querySelectorAll<HTMLElement>(TABBABLE)].filter(
    (element) => element.tabIndex >= 0 && !element.matches(':disabled'),
  );
  const focused = document.activeElement;

  return e.shiftKey
    ? focused === content || focused === stops[0]
    : focused === (stops.at(-1) ?? content);
};

const PopoverContent = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, PopoverContentProps<T>>,
) => {
  const others = omit(props as PopoverContentProps, 'class');

  const context = PopoverPrimitive.usePopoverContext();

  // The content is at the end of the page, so Tab past its edge would not come back to the
  // button that opened it.
  const handleKeyDown = (e: KeyboardEvent & { currentTarget: HTMLElement }) => {
    const trigger = context.triggerRef();

    // A list opened inside takes its own Tab, and the event still gets here.
    if (
      e.defaultPrevented ||
      e.key !== 'Tab' ||
      !trigger ||
      !isTabOut(e, e.currentTarget)
    ) {
      return;
    }

    e.preventDefault();
    trigger.focus();
    context.close();
  };

  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        onKeyDown={handleKeyDown}
        class={cn(
          `
            w-72 rounded-md bg-popover p-4 text-popover-foreground shadow-md
            data-closed:animate-out data-closed:fade-out-0
            data-closed:zoom-out-95 data-closed:fill-mode-forwards
            data-closed:pointer-events-none
            data-expanded:animate-in data-expanded:fade-in-0
            data-expanded:zoom-in-95
            z-50 origin-(--kb-popover-content-transform-origin) border
            outline-none
          `,
          props.class,
        )}
        {...others}
      />
    </PopoverPrimitive.Portal>
  );
};

export { Popover, PopoverTrigger, PopoverContent };
