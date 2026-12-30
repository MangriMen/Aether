import type { Component } from 'solid-js';

import { CombinedTooltip } from '@/shared/ui-kit';

export type HeaderNameProps = { name: string };

/** The name of the instance, in a size set by the width of the window. */
export const HeaderName: Component<HeaderNameProps> = (props) => (
  <h2
    data-flight='title'
    class='
      instance-name pt-[0.15em] pb-[0.1em] line-clamp-2 wrap-anywhere
      text-(length:--name-size-page-narrow)
      min-[900px]:text-(length:--name-size-page)
      min-[1600px]:line-clamp-1 min-[1600px]:text-(length:--name-size-page-wide)
    '
  >
    <CombinedTooltip label={props.name} as='span'>
      {props.name}
    </CombinedTooltip>
  </h2>
);
