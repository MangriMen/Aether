import type { JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import { Show } from 'solid-js';

import type { Version } from '@/features/minecraft';

import { useTranslation } from '@/shared/i18n';
import {
  Combobox,
  ComboboxControl,
  ComboboxItem,
  type CollectionNode,
} from '@/shared/ui-kit';

import { matchesVersion } from '../model/versions';
import { GameVersionList } from './GameVersionList';
import { GameVersionTrigger } from './GameVersionTrigger';

export type GameVersionSelectProps = {
  versions: Version[];
  /** Snapshots included, whether the list shows them or not. */
  allVersions: Version[];
  value: string | undefined;
  placeholder: string;
  disabled?: boolean;
  includesSnapshots: boolean;
  /** The list has no release, so the snapshots cannot be hidden. */
  snapshotsOnly: boolean;
  onIncludesSnapshotsChange: (include: boolean) => void;
  onChange: (version: string) => void;
};

/** The game version, out of a list with a search and the switch for snapshots at its top. */
export const GameVersionSelect: Component<GameVersionSelectProps> = (props) => {
  const [{ t }] = useTranslation();

  const VersionRow = (row: {
    item: CollectionNode<Version>;
    style?: JSX.CSSProperties;
  }) => (
    <ComboboxItem item={row.item} style={row.style}>
      <div class='gap-2 flex justify-between'>
        {row.item.rawValue.id}
        <Show when={row.item.rawValue.type === 'snapshot'}>
          <span class='text-muted-foreground'>
            {t('createInstance.snapshot')}
          </span>
        </Show>
      </div>
    </ComboboxItem>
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
      options={props.versions}
      value={
        props.versions.find((version) => version.id === props.value) ?? null
      }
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
      itemComponent={(itemProps) => <VersionRow item={itemProps.item} />}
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
        row={VersionRow}
      />
    </Combobox>
  );
};
