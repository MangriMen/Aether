import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createMemo, createSignal, omit } from 'solid-js';

import type { IconButtonProps } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import {
  IconButton,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useProgressMenuShowActions } from '../lib/useProgressMenuShowActions';
import { useProgressIndex } from '../model/progressStore';
import { hasRunningBars } from '../model/progressTree';
import { ProgressBadge } from './ProgressBadge';
import { ProgressPopover } from './ProgressPopover';

export type ProgressMenuButtonProps<T extends ValidComponent = 'button'> =
  PolymorphicProps<T, IconButtonProps<T>>;

export const ProgressMenuButton: Component<ProgressMenuButtonProps> = (
  props,
) => {
  const others = omit(props, 'class');

  const [{ t }] = useTranslation();
  const index = useProgressIndex();
  const payloadValues = createMemo(() => index().roots);

  const [isOpen, setIsOpen] = createSignal(false);
  useProgressMenuShowActions(
    index,
    () => setIsOpen(false),
    () => setIsOpen(true),
  );

  return (
    <Popover open={isOpen()} onOpenChange={setIsOpen}>
      <PopoverTrigger
        as={IconButton}
        class={cn('p-0 px-1 aspect-square', props.class, {
          'bg-success/10': isOpen(),
          invisible: !payloadValues().length,
        })}
        variant='ghost'
        aria-label={t('progress.ongoingTasks')}
        {...others}
      >
        <ProgressBadge
          class='pointer-events-none'
          isSpinning={hasRunningBars(index())}
        />
      </PopoverTrigger>
      {/* A child, not `as`: in Kobalte 2 the content is a plain `div` that ignores `as`. */}
      <PopoverContent
        class='w-80 px-1 py-3'
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <ProgressPopover payloads={payloadValues} />
      </PopoverContent>
    </Popover>
  );
};
