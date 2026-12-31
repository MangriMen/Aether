import type { Component } from 'solid-js';

import { CombinedTooltip } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type InstanceHeroNameProps = {
  ref: (element: HTMLElement) => void;
  textRef: (element: HTMLElement) => void;
  name: string;
  size: number;
  /** The name does not fit even at its smallest: the whole of it is in a tooltip. */
  isClipped: boolean;
  class?: string;
};

/** The name in large type, in the size `useFitName` has found for it. */
export const InstanceHeroName: Component<InstanceHeroNameProps> = (props) => (
  <div ref={(element) => props.ref(element)} class={cn('min-w-0', props.class)}>
    <h3
      ref={(element) => props.textRef(element)}
      data-flight='title'
      class='instance-name line-clamp-2 pt-[0.15em] pb-[0.1em] wrap-anywhere'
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
  </div>
);
