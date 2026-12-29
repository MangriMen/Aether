import type { Component } from 'solid-js';

import type { BrokenInstance, Instance } from '@/features/instance';

import { CARD_SLOT_ATTRIBUTE } from '../lib/useCardFlip';
import { isBrokenItem } from '../model/instanceOrder';
import { BrokenInstanceCard } from './BrokenInstanceCard';
import { InstanceControlledCard } from './InstanceControlledCard';

export type InstanceCardSlotProps = {
  instance: Instance | BrokenInstance;
  /** A filtered out card is not removed: to build it again takes long enough to be seen. */
  hidden: boolean;
  holdMenu: (id: string) => (isOpen: boolean) => void;
  holdDialog: (id: string) => (isOpen: boolean) => void;
};

/** The place of one instance in the grid. */
export const InstanceCardSlot: Component<InstanceCardSlotProps> = (props) => (
  <div {...{ [CARD_SLOT_ATTRIBUTE]: '' }} hidden={props.hidden}>
    {isBrokenItem(props.instance) ? (
      <BrokenInstanceCard
        instance={props.instance}
        onMenuOpenChange={props.holdMenu(props.instance.id)}
        onDialogOpenChange={props.holdDialog(props.instance.id)}
      />
    ) : (
      <InstanceControlledCard
        instance={props.instance}
        onMenuOpenChange={props.holdMenu(props.instance.id)}
        onDialogOpenChange={props.holdDialog(props.instance.id)}
      />
    )}
  </div>
);
