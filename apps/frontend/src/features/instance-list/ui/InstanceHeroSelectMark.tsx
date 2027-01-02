import type { Component } from 'solid-js';

import type { Instance } from '@/features/instance';

import { useTranslation } from '@/shared/i18n';
import { Checkbox } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { HERO_PLACE } from '../model/selection';
import {
  SELECT_PLACE_ATTRIBUTE,
  useCardSelection,
} from '../model/selectionContext';

/**
 * The checkbox of the block at the top. A real one, with a name and the focus: the block has no
 * card button to say whether it is selected.
 */
export const InstanceHeroSelectMark: Component<{ instance: Instance }> = (
  props,
) => {
  const [{ t }] = useTranslation();
  const selection = useCardSelection();

  // The change of a checkbox does not tell of Shift: it is read from what led to it.
  let isShift = false;

  const noteShift = (event: MouseEvent | KeyboardEvent) => {
    isShift = event.shiftKey;
  };

  return (
    <div
      {...{ [SELECT_PLACE_ATTRIBUTE]: HERO_PLACE }}
      onPointerDown={noteShift}
      onKeyDown={noteShift}
      role='presentation'
      data-select-mark=''
      class={cn(
        `
          top-0 left-0 absolute z-10 opacity-0 group-hover/hero:opacity-100
          focus-within:opacity-100
        `,
        { 'opacity-100': selection.isMode() },
      )}
    >
      <Checkbox
        checked={selection.isSelected(props.instance)}
        onChange={() => {
          if (isShift) {
            selection.press(props.instance, HERO_PLACE, {
              shiftKey: true,
              ctrlKey: false,
              metaKey: false,
            });
          } else {
            selection.toggle(props.instance, HERO_PLACE);
          }
        }}
        label={
          <span class='sr-only'>
            {t('home.selection.selectNamed', { name: props.instance.name })}
          </span>
        }
      />
    </div>
  );
};
