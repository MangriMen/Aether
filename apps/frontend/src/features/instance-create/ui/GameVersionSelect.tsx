import type { Component } from 'solid-js';

import { createMemo, createSignal } from 'solid-js';

import type { Version } from '@/features/minecraft';

import { Combobox, ComboboxControl } from '@/shared/ui-kit';

import type { GameVersionSearchProps } from './GameVersionSearch';

import { matchesVersion, sortVersionsByQuery } from '../model/versions';
import { GameVersionList } from './GameVersionList';
import { GameVersionTrigger } from './GameVersionTrigger';

export type GameVersionSelectProps = GameVersionSearchProps & {
  versions: Version[];
  value: string | undefined;
  placeholder: string;
  disabled?: boolean;
  onChange: (version: string) => void;
};

/** The game version, out of a list with a search and the switch for snapshots at its top. */
export const GameVersionSelect: Component<GameVersionSelectProps> = (props) => {
  // A memo: the combobox empties its search when the value is told anew, and another list with
  // the same version chosen, as the switch makes, is not that.
  const chosen = createMemo(
    () => props.versions.find((version) => version.id === props.value) ?? null,
  );
  // The combobox filters the options and keeps their order, so the order of a search is made here.
  const [query, setQuery] = createSignal('');
  const options = createMemo(() =>
    sortVersionsByQuery(props.versions, query()),
  );

  return (
    <Combobox<Version>
      class='w-full'
      virtualized
      // Holds the focus between the search and the switch, as a select holds it in its list.
      modal
      triggerMode='manual'
      allowsEmptyCollection
      disallowEmptySelection
      disabled={props.disabled}
      options={options()}
      onInputChange={setQuery}
      value={chosen()}
      onChange={(version) => {
        if (version) {
          props.onChange(version.id);
        }
      }}
      optionValue='id'
      optionTextValue='id'
      // The field of this combobox is a search: it never shows the chosen version.
      optionLabel={() => ''}
      defaultFilter={(version, query) => matchesVersion(version.id, query)}
    >
      <ComboboxControl<Version>>
        <GameVersionTrigger
          value={props.value}
          placeholder={props.placeholder}
        />
      </ComboboxControl>
      <GameVersionList
        allVersions={props.allVersions}
        includesSnapshots={props.includesSnapshots}
        snapshotsOnly={props.snapshotsOnly}
        onIncludesSnapshotsChange={props.onIncludesSnapshotsChange}
      />
    </Combobox>
  );
};
