import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createMemo, createSignal, omit } from 'solid-js';

import type { ButtonProps } from '@/shared/ui-kit';

import {
  Button,
  CombinedTooltip,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useProgressMenuShowActions } from '../lib/useProgressMenuShowActions';
import { useTaskIndicator } from '../lib/useTaskIndicator';
import { useProgressIndex } from '../model/progressStore';
import { ProgressIndicator } from './ProgressIndicator';
import { ProgressPopover } from './ProgressPopover';

export type ProgressMenuButtonProps<T extends ValidComponent = 'button'> =
  PolymorphicProps<T, ButtonProps<T>>;

export const ProgressMenuButton: Component<ProgressMenuButtonProps> = (
  props,
) => {
  const others = omit(props, 'class');

  const index = useProgressIndex();
  const payloadValues = createMemo(() => index().roots);
  const indicator = useTaskIndicator(index);

  const [isOpen, setIsOpen] = createSignal(false);
  useProgressMenuShowActions(
    index,
    () => setIsOpen(false),
    () => setIsOpen(true),
  );

  return (
    // By the right edge, which stays put when the button folds into the icon.
    <Popover open={isOpen()} onOpenChange={setIsOpen} placement='bottom-end'>
      {/* A function: both the trigger and the tooltip take `as`. */}
      <PopoverTrigger
        as={(triggerProps: object) => (
          <CombinedTooltip
            {...triggerProps}
            label={
              indicator.isCollapsed() ? indicator.label() : indicator.text()
            }
            // Over the open list it would only be in the way.
            disableTooltip={isOpen()}
            as={Button}
            class={cn(
              'h-7 min-w-0 justify-start overflow-hidden px-2.5',
              // Both widths are set: a width of `auto` cannot be moved to.
              {
                'w-14 gap-0 shrink-0': indicator.isCollapsed(),
                'w-50 gap-2 shrink': !indicator.isCollapsed(),
                'transition-[width,color,background-color,border-color] duration-move':
                  indicator.finished(),
                'border-foreground/40': isOpen(),
                hidden: indicator.isEmpty(),
              },
              props.class,
            )}
            variant={indicator.isDoneLine() ? 'success' : 'secondary'}
            aria-label={indicator.label()}
            {...others}
          >
            <ProgressIndicator
              text={indicator.text()}
              percent={indicator.percent()}
              count={indicator.count()}
              hasError={indicator.hasError()}
              // Kept while the line fades out, so that the name does not jump.
              isDone={indicator.finished() === 'done'}
              isCollapsed={indicator.isCollapsed()}
            />
          </CombinedTooltip>
        )}
      />
      {/* A child, not `as`: in Kobalte 2 the content is a plain `div` that ignores `as`. */}
      <PopoverContent
        // Without tasks the trigger is hidden, and the closing content would
        // jump to the corner of the window, having nothing to hang on.
        class={cn('w-80 px-1 py-3', { hidden: indicator.isEmpty() })}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <ProgressPopover payloads={payloadValues} />
      </PopoverContent>
    </Popover>
  );
};
