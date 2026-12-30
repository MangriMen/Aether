import { For, type Component } from 'solid-js';

import { Badge } from '@/shared/ui-kit';

import { TechnicalText } from './TechnicalText';

export type PluginChipListProps = {
  items: string[];
  /** The items the user is warned about. */
  warn?: string[];
};

/** Function names and hosts a plugin asks for. */
export const PluginChipList: Component<PluginChipListProps> = (props) => (
  <div class='gap-1.5 flex flex-wrap'>
    <For each={props.items}>
      {(item) => (
        <Badge
          variant={props.warn?.includes(item) ? 'warning' : 'outline'}
          class='max-w-full'
        >
          <TechnicalText class='min-w-0' value={item} />
        </Badge>
      )}
    </For>
  </div>
);
