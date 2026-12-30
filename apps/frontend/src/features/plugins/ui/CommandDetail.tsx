import { For, Show, type Component } from 'solid-js';

import { cn } from '@/shared/utils';

import { TechnicalText } from './TechnicalText';

export type CommandDetailProps = {
  label: string | undefined;
  /** One per line, so that where an argument ends is seen. */
  values: (string | undefined)[];
  /**
   * The app's own words after a value. Apart from it: a formatted size holds a no-break space,
   * which the technical text would mark as a hidden character.
   */
  note?: string;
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
        <dd class='text-sm'>
          <TechnicalText value={value ?? ''} />
          <Show when={props.note}>
            {(note) => <span class='font-mono'> ({note()})</span>}
          </Show>
        </dd>
      )}
    </For>
  </div>
);
