import { For, type Component } from 'solid-js';

import { cn } from '@/shared/utils';

import { TechnicalText } from './TechnicalText';

export type CommandDetailProps = {
  label: string | undefined;
  /** One per line, so that where an argument ends is seen. */
  values: (string | undefined)[];
  warn?: boolean;
};

export const CommandDetail: Component<CommandDetailProps> = (props) => (
  <div class='gap-0.5 flex flex-col'>
    <dt
      class={cn('text-xs text-muted-foreground', {
        'text-warning-soft-foreground': props.warn,
      })}
    >
      {props.label}
    </dt>
    <For each={props.values}>
      {(value) => (
        // Clipped: marks stacked on a letter must not climb over the label above.
        <dd class='text-sm overflow-hidden'>
          <TechnicalText value={value ?? ''} />
        </dd>
      )}
    </For>
  </div>
);
