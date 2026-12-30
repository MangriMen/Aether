import type { Component } from 'solid-js';

import { CombinedTooltip } from '@/shared/ui-kit';

import { useFitName } from '../lib/useFitName';

export type InstanceHeroNameProps = { name: string };

/** The name in the largest type that fits the room of the block. */
export const InstanceHeroName: Component<InstanceHeroNameProps> = (props) => {
  const { fit, setBox, setText } = useFitName(() => props.name);

  return (
    <div
      ref={setBox}
      class='min-h-0 flex flex-1 flex-col justify-end overflow-hidden'
    >
      <h3
        ref={setText}
        data-flight='title'
        class='instance-name line-clamp-2 pt-[0.15em] pb-[0.1em] wrap-anywhere'
        style={{ 'font-size': `${fit().size}px` }}
      >
        <CombinedTooltip
          label={props.name}
          disableTooltip={!fit().isClipped}
          as='span'
        >
          {props.name}
        </CombinedTooltip>
      </h3>
    </div>
  );
};
