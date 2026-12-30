import IconMdiAlertOutline from '~icons/mdi/alert-outline';
import { For, Show, type Component } from 'solid-js';

import { FieldLabel } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { TechnicalText } from './TechnicalText';

export type PluginChangeListProps = {
  label: string | undefined;
  /** Shown only when it has items. `technical`: a function or a host, not a name. */
  items: { text: string; warn?: boolean; technical?: boolean }[];
};

/** One kind of change of an update, a row each. */
export const PluginChangeList: Component<PluginChangeListProps> = (props) => (
  <Show when={props.items.length > 0}>
    <div class='gap-1.5 flex shrink-0 flex-col'>
      <FieldLabel>{props.label}</FieldLabel>
      <ul class='rounded-md bg-surface divide-y border text-sm'>
        <For each={props.items}>
          {(item) => (
            <li
              class={cn('gap-2 px-3 py-1.5 flex items-start', {
                'text-warning-soft-foreground': item.warn,
              })}
            >
              <Show when={item.warn}>
                <IconMdiAlertOutline
                  aria-hidden='true'
                  class='mt-0.5 shrink-0'
                />
              </Show>
              <Show
                when={item.technical}
                fallback={
                  <span class='min-w-0 wrap-anywhere'>{item.text}</span>
                }
              >
                <TechnicalText class='min-w-0' value={item.text} />
              </Show>
            </li>
          )}
        </For>
      </ul>
    </div>
  </Show>
);
