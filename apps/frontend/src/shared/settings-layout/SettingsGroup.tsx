import type { ComponentProps } from '@solidjs/web';

import { type Component, omit } from 'solid-js';

import { cn } from '@/shared/utils';

export type SettingsGroupProps = ComponentProps<'div'>;

/** One backing for several settings, divided by lines: rows need no frame of their own. */
export const SettingsGroup: Component<SettingsGroupProps> = (props) => {
  const others = omit(props, 'class');

  return (
    <div
      // `shrink-0`: a clipping box in a scrolling column would be squeezed, not scrolled.
      class={cn(
        'rounded-lg bg-surface flex shrink-0 flex-col divide-y overflow-hidden border',
        props.class,
      )}
      {...others}
    />
  );
};
