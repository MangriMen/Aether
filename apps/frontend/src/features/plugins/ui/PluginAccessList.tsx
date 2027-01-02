import { For, Show, type Component } from 'solid-js';

import { FieldLabel } from '@/shared/ui-kit';

import type { PluginAccessEntry } from '../model/pluginAccess';

import { TechnicalText } from './TechnicalText';

export type PluginAccessListProps = {
  label: string | undefined;
  access: PluginAccessEntry[];
};

/** What a plugin's settings give it, one per line. */
export const PluginAccessList: Component<PluginAccessListProps> = (props) => (
  <div class='gap-1.5 flex flex-col'>
    <FieldLabel>{props.label}</FieldLabel>
    <ul class='text-sm'>
      <For each={props.access}>
        {(entry) => (
          <li class='wrap-anywhere'>
            <TechnicalText value={entry.target} />
            <Show when={entry.folder}>
              {(folder) => (
                <>
                  {' · '}
                  <TechnicalText value={folder()} />
                </>
              )}
            </Show>
            <Show when={entry.mode}>{(mode) => <> ({mode()})</>}</Show>
          </li>
        )}
      </For>
    </ul>
  </div>
);
