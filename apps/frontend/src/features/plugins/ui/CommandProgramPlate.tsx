import { Show, type Component } from 'solid-js';

import { useHasMoreBelow } from '../lib/useHasMoreBelow';
import { CommandDetail } from './CommandDetail';
import { MoreBelowSign } from './MoreBelowSign';

export type CommandProgramPlateProps = {
  label: string | undefined;
  program: string | undefined;
  warn: boolean;
};

/**
 * The program a plugin asks to run. The height is limited, for the text is the plugin's and
 * must not push the question away; a low window has room for less of it.
 */
export const CommandProgramPlate: Component<CommandProgramPlateProps> = (
  props,
) => {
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
          values={[props.program]}
          warn={props.warn}
        />
      </dl>
      <Show when={hasMoreBelow()}>
        <MoreBelowSign />
      </Show>
    </div>
  );
};
