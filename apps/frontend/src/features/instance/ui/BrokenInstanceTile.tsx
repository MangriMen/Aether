import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';

import IconMdiAlertCircle from '~icons/mdi/alert-circle';
import { merge, omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { getBrokenMessage, type BrokenInstance } from '../model/brokenInstance';
import {
  getInstanceCardClass,
  getInstanceCardIconClass,
  INSTANCE_CARD_SELECTED_CLASS,
  type InstanceCardView,
} from '../model/instanceCardClass';
import { InstanceIcon } from './InstanceIcon';

export type BrokenInstanceTileProps = {
  instance: BrokenInstance;
  view?: InstanceCardView;
  isSelected?: boolean;
  class?: string;
};

/**
 * The card of an instance the launcher cannot read: the size and the look of an instance's card,
 * with a mark where the state of a running one goes. What happened is in the tooltip, and the
 * technical cause in the details the click opens.
 */
export const BrokenInstanceTile = <T extends ValidComponent = 'button'>(
  props: PolymorphicProps<T, BrokenInstanceTileProps>,
) => {
  const merged = merge({ as: 'button' }, props);

  const others = omit(merged, 'instance', 'view', 'isSelected', 'class');

  const [{ t }] = useTranslation();

  const isRow = () => props.view === 'rows';
  const isTile = () => props.view === 'tile';

  // Under the middle of a row would be far from the pointer, and a tile is at the bottom of the
  // page.
  const placement = () => {
    if (isTile()) {
      return 'top';
    }

    return isRow() ? 'bottom-start' : 'bottom';
  };

  return (
    <CombinedTooltip
      class={cn(props.class, getInstanceCardClass(props.view), {
        [INSTANCE_CARD_SELECTED_CLASS]: props.isSelected,
      })}
      placement={placement()}
      label={
        <div class='max-w-64 gap-0.5 flex flex-col'>
          <span class='font-medium break-all'>{props.instance.id}</span>
          <span class='wrap-break-word line-clamp-4'>
            {getBrokenMessage(props.instance.reason, t)}
          </span>
        </div>
      }
      {...others}
    >
      <InstanceIcon
        class={getInstanceCardIconClass(props.view)}
        id={props.instance.id}
        cubeSeed={props.instance.cubeSeed}
        isBroken
        alt=''
      />
      <div
        class={cn('flex flex-col select-none', {
          contents: isRow(),
          'min-w-0 flex-1': isTile(),
        })}
      >
        <div class='truncate'>{props.instance.id}</div>
        <div class='text-sm text-muted-foreground truncate'>
          {t('instance.broken.label')}
        </div>
      </div>
      <IconMdiAlertCircle
        class={cn('text-destructive-soft-foreground absolute drop-shadow-md', {
          'top-2 right-2 size-5': !isRow() && !isTile(),
          'top-1 left-8 size-4': isRow(),
          // Where the play button of an installed one is.
          'top-1/2 right-4 size-5 -translate-y-1/2': isTile(),
        })}
        aria-hidden='true'
      />
    </CombinedTooltip>
  );
};
