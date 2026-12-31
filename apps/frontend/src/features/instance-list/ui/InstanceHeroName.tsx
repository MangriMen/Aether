import type { Component } from 'solid-js';

import { CombinedTooltip } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type InstanceHeroNameProps = {
  ref: (element: HTMLElement) => void;
  name: string;
  size: number;
  /** The name does not fit even at its smallest: the whole of it is in a tooltip. */
  isClipped: boolean;
  class?: string;
};

/** The name in large type, in the size `useFitName` has found for it. */
export const InstanceHeroName: Component<InstanceHeroNameProps> = (props) => (
  <h3
    ref={(element) => props.ref(element)}
    data-flight='title'
    class={cn(
      'instance-name line-clamp-2 min-w-0 pt-[0.15em] pb-[0.1em] wrap-anywhere',
      props.class,
    )}
    style={{ 'font-size': `${props.size}px` }}
  >
    <CombinedTooltip
      label={props.name}
      disableTooltip={!props.isClipped}
      as='span'
    >
      {props.name}
    </CombinedTooltip>
  </h3>
);
