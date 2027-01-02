import type { Component } from 'solid-js';

import IconMdiClose from '~icons/mdi/close';
import { onSettled, Show } from 'solid-js';

import { isBrokenItem } from '@/features/instance';
import { AddToGroupButton } from '@/features/instance-groups';
import { useTranslation } from '@/shared/i18n';
import { Button, CombinedTooltip, IconButton } from '@/shared/ui-kit';

import type { InstanceSelection } from '../lib/useInstanceSelection';

/** How far the toasts of the app stand from the bottom of the window. */
const TOAST_LIFT = '--toast-lift';

export type SelectionBarProps = {
  ref?: (element: HTMLDivElement) => void;
  selection: InstanceSelection;
  /** What the selection is said to be, here and to a screen reader. */
  summary: string | undefined;
  onClose: () => void;
  /** The selected ones are in a group of the user now. */
  onAddedToGroup: () => void;
  onNewGroupSaved: () => void;
};

/**
 * What can be done with the selected instances, over the bottom of the list. It stays at the
 * end of the scrolled content, so the last row is never under it.
 */
export const SelectionBar: Component<SelectionBarProps> = (props) => {
  const [{ t }] = useTranslation();

  let bar: HTMLDivElement | undefined;

  // Toasts come from the bottom too, and would lie over the bar: they are raised above it.
  onSettled(() => {
    const { style } = document.documentElement;

    style.setProperty(TOAST_LIFT, '3.5rem');

    return () => style.removeProperty(TOAST_LIFT);
  });

  /** A damaged one is not put into a group. */
  const groupableIds = () =>
    props.selection
      .visible()
      .filter((instance) => !isBrokenItem(instance))
      .map(({ id }) => id);

  const selectAll = () => {
    // The button goes with what it selected: its neighbour takes the focus.
    bar?.querySelector<HTMLElement>('[data-selection-close]')?.focus();
    props.selection.selectAll();
  };

  return (
    <div class='bottom-0 pt-2 sticky z-20 mt-auto flex shrink-0 justify-center'>
      <div
        ref={(element: HTMLDivElement) => {
          bar = element;
          props.ref?.(element);
        }}
        role='group'
        aria-label={t('home.selection.label')}
        class='
          gap-2 rounded-md bg-popover py-1.5 pr-1.5 pl-3 text-sm
          text-popover-foreground shadow-md flex items-center border
          whitespace-nowrap
        '
      >
        <span class='mr-1 font-medium'>{props.summary}</span>
        <Show when={props.selection.canSelectMore()}>
          <Button variant='ghost' size='sm' onClick={selectAll}>
            {t('home.selection.selectAll', {
              total: props.selection.selectableCount(),
            })}
          </Button>
        </Show>
        {/* The actions on the selected ones go here, before the way out. */}
        <AddToGroupButton
          instanceIds={groupableIds()}
          onAdded={props.onAddedToGroup}
          onNewGroupSaved={props.onNewGroupSaved}
        />
        <CombinedTooltip
          data-selection-close=''
          label={t('home.selection.clear')}
          as={IconButton}
          class='size-8 p-0 text-lg'
          variant='ghost'
          size='sm'
          icon={IconMdiClose}
          onClick={() => props.onClose()}
        />
      </div>
    </div>
  );
};
