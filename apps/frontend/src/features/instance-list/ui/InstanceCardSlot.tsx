import type { Component } from 'solid-js';

import {
  isBrokenItem,
  type BrokenInstance,
  type Instance,
  type InstanceCardView,
} from '@/features/instance';
import { cn } from '@/shared/utils';

import { CARD_SLOT_ATTRIBUTE } from '../lib/useCardFlip';
import { BrokenInstanceCard } from './BrokenInstanceCard';
import { InstanceControlledCard } from './InstanceControlledCard';

export type InstanceCardSlotProps = {
  instance: Instance | BrokenInstance;
  view: InstanceCardView;
  /** Which of the places of the instance this is. */
  place: string;
  /** A filtered out card is not removed: to build it again takes long enough to be seen. */
  hidden: boolean;
  holdMenu: (id: string) => (isOpen: boolean) => void;
  holdDialog: (id: string) => (isOpen: boolean) => void;
  onNewGroupSaved?: () => void;
};

/** The place of one instance in the grid. */
export const InstanceCardSlot: Component<InstanceCardSlotProps> = (props) => (
  <div
    {...{ [CARD_SLOT_ATTRIBUTE]: '' }}
    // Tiles share their row, none wider than it needs for a name.
    class={cn({ 'min-w-0 max-w-80 flex-1': props.view === 'tile' })}
    hidden={props.hidden}
  >
    {isBrokenItem(props.instance) ? (
      <BrokenInstanceCard
        instance={props.instance}
        view={props.view}
        place={props.place}
        onMenuOpenChange={props.holdMenu(props.instance.id)}
        onDialogOpenChange={props.holdDialog(props.instance.id)}
      />
    ) : (
      <InstanceControlledCard
        instance={props.instance}
        view={props.view}
        place={props.place}
        onMenuOpenChange={props.holdMenu(props.instance.id)}
        onDialogOpenChange={props.holdDialog(props.instance.id)}
        onNewGroupSaved={props.onNewGroupSaved}
      />
    )}
  </div>
);
