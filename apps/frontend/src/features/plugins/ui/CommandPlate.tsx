import { Show, type Component } from 'solid-js';

import { MoreBelowSign, useHasMoreBelow } from '@/shared/ui-kit';

import { CommandDetail } from './CommandDetail';

export type CommandPlateProps = {
  label: string | undefined;
  value: string | undefined;
  warn?: boolean;
};

/**
 * A part of the command a plugin asks to run that is not folded. The height is limited, for the
 * text is the plugin's and must not push the question away; a low window has room for less of it.
 */
export const CommandPlate: Component<CommandPlateProps> = (props) => {
  const [hasMoreBelow, scrollerRef] = useHasMoreBelow();

  return (
    <div class='relative shrink-0'>
      <dl
        ref={scrollerRef}
        class='
          max-h-16 rounded-md bg-surface px-3 py-1 overflow-y-auto border
          [@media(min-height:37.5rem)]:max-h-32
        '
      >
        <CommandDetail
          label={props.label}
          values={[props.value]}
          warn={props.warn}
        />
      </dl>
      <Show when={hasMoreBelow()}>
        <MoreBelowSign />
      </Show>
    </div>
  );
};
