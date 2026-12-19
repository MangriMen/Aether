import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createMemo, createSignal, splitProps } from 'solid-js';

import type { IconButtonProps } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import {
  IconButton,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { ProgressPopover } from './ProgressPopover';

import { useProgressMenuShowActions } from '../lib/useProgressMenuShowActions';
import { useProgressIndex } from '../model/progressStore';
import { ProgressBadge } from './ProgressBadge';

export type ProgressMenuButtonProps<T extends ValidComponent = 'button'> =
  PolymorphicProps<T, IconButtonProps<T>> & {
    popoverComponent: typeof ProgressPopover;
  };

export const ProgressMenuButton: Component<ProgressMenuButtonProps> = (
  props,
) => {
  const [local, others] = splitProps(props, ['popoverComponent', 'class']);

  const [{ t }] = useTranslation();
  const index = useProgressIndex();
  const payloadValues = createMemo(() => index().roots);

  const [isOpen, setIsOpen] = createSignal(false);
  useProgressMenuShowActions(
    () => payloadValues().length,
    () => setIsOpen(false),
    () => setIsOpen(true),
  );

  return (
    <Popover open={isOpen()} onOpenChange={setIsOpen}>
      <PopoverTrigger
        as={IconButton}
        class={cn('p-0 px-1 aspect-square', local.class, {
          'bg-success/10': isOpen(),
          invisible: !payloadValues().length,
        })}
        variant='ghost'
        aria-label={t('progress.ongoingTasks')}
        {...others}
      >
        <ProgressBadge class='pointer-events-none' />
      </PopoverTrigger>
      <PopoverContent
        class='w-80 px-1 py-3'
        onOpenAutoFocus={(e) => e.preventDefault()}
        as={local.popoverComponent}
        payloads={payloadValues}
      />
    </Popover>
  );
};
