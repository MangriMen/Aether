import type { Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { ComboboxTrigger, useComboboxContext } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type GameVersionTriggerProps = {
  value: string | undefined;
  placeholder: string;
};

/** The keys that open a select. */
const OPEN_KEYS = new Set(['Enter', ' ', 'ArrowDown', 'ArrowUp']);

/** The closed field: the chosen version on a button that opens the list, as a select has it. */
export const GameVersionTrigger: Component<GameVersionTriggerProps> = (
  props,
) => {
  const [{ t }] = useTranslation();
  const combobox = useComboboxContext();

  // The trigger of a combobox leaves the keyboard to the input, which is inside the list here.
  const handleKeyDown = (event: KeyboardEvent) => {
    if (OPEN_KEYS.has(event.key)) {
      event.preventDefault();
      combobox.open(false, 'manual');
    }
  };

  return (
    <ComboboxTrigger
      class='gap-2 px-3 min-w-0 w-full justify-between rounded-md'
      tabindex={0}
      aria-label={`${t('common.gameVersion')}: ${props.value ?? props.placeholder}`}
      onKeyDown={handleKeyDown}
    >
      <span class={cn('truncate', { 'text-muted-foreground': !props.value })}>
        {props.value ?? props.placeholder}
      </span>
    </ComboboxTrigger>
  );
};
