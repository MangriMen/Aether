import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import type { ButtonProps } from '@/shared/ui-kit';

import {
  Button,
  CombinedTooltip,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useTaskIndicator } from '../lib/useTaskIndicator';
import { useTasksPopover } from '../lib/useTasksPopover';
import { useTextOverflow } from '../lib/useTextOverflow';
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
  const indicator = useTaskIndicator(index);
  const popover = useTasksPopover(index);
  const [isTextCut, textRef] = useTextOverflow(indicator.text);

  const variant = () => {
    if (indicator.isFailed()) {
      return 'destructive';
    }

    return indicator.isDoneLine() ? 'success' : 'secondary';
  };

  return (
    // By the right edge, which stays put when the button folds into the icon.
    <Popover
      open={popover.isOpen()}
      onOpenChange={popover.setOpen}
      placement='bottom-end'
    >
      {/* A function: both the trigger and the tooltip take `as`. */}
      <PopoverTrigger
        as={(triggerProps: object) => (
          <CombinedTooltip
            {...triggerProps}
            label={
              indicator.isCollapsed() ? indicator.label() : indicator.text()
            }
            // Over the open list it would only be in the way, and under a name shown whole
            // it would only say it again.
            disableTooltip={
              popover.isOpen() || (!indicator.isCollapsed() && !isTextCut())
            }
            as={Button}
            class={cn(
              'h-7 min-w-0 justify-start overflow-hidden px-2.5',
              // Both widths are set: a width of `auto` cannot be moved to.
              {
                'w-14 gap-0 shrink-0': indicator.isCollapsed(),
                'w-50 gap-2 shrink': !indicator.isCollapsed(),
                'transition-[width,color,background-color,border-color] duration-move':
                  indicator.finished(),
                'border-foreground/40': popover.isOpen(),
                hidden: indicator.isEmpty(),
              },
              props.class,
            )}
            variant={variant()}
            aria-label={indicator.spokenLabel()}
            onFocusIn={() => indicator.setIsFocused(true)}
            onFocusOut={() => indicator.setIsFocused(false)}
            onKeyDown={popover.onTriggerKeyDown}
            data-task-indicator=''
            {...others}
          >
            <ProgressIndicator
              text={indicator.text()}
              textRef={textRef}
              percent={indicator.percent()}
              count={indicator.count()}
              hasError={indicator.hasError()}
              isFailed={indicator.isFailed()}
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
        class={cn(
          'w-104 p-0 flex max-h-[min(30rem,calc(100vh-4rem))] flex-col',
          { hidden: indicator.isEmpty() },
        )}
        onOpenAutoFocus={popover.onOpenAutoFocus}
        onCloseAutoFocus={popover.onCloseAutoFocus}
      >
        <ProgressPopover onShowDetails={popover.showDetails} />
      </PopoverContent>
    </Popover>
  );
};
