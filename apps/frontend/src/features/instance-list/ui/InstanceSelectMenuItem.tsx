import type { Component } from 'solid-js';

import { Show } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { ContextMenuItem } from '@/shared/ui-kit';

import type { SelectableInstance } from '../model/selection';

import { useCardSelection } from '../model/selectionContext';

export type InstanceSelectMenuItemProps = {
  instance: SelectableInstance;
  place: string;
  /** Holds the action until the menu has gone and given the focus back. */
  afterMenuClosed: (action: () => void) => void;
  disabled?: boolean;
};

/** "Select" in the menu of an instance on the home page: the way in without a pointer. */
export const InstanceSelectMenuItem: Component<InstanceSelectMenuItemProps> = (
  props,
) => {
  const [{ t }] = useTranslation();
  const selection = useCardSelection();

  return (
    <Show when={selection.isEnabled() && !selection.isFrozen()}>
      <ContextMenuItem
        class='w-full'
        disabled={props.disabled}
        onSelect={() => {
          // Of the instance as chosen: the menu may be another one's by the time it has gone.
          const { instance, place } = props;

          props.afterMenuClosed(() => selection.toggle(instance, place));
        }}
      >
        {t('home.selection.select')}
      </ContextMenuItem>
    </Show>
  );
};
