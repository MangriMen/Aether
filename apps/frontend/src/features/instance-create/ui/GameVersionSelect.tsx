import type { Component } from 'solid-js';

import { Show } from 'solid-js';

import type { Version } from '@/features/minecraft';

import { useTranslation } from '@/shared/i18n';
import { Checkbox } from '@/shared/ui-kit';

import { VirtualizedVersionSelect } from './VirtualizedVersionSelect';

export type GameVersionSelectProps = {
  versions: Version[];
  value: string | undefined;
  placeholder: string;
  disabled?: boolean;
  includesSnapshots: boolean;
  /** The list has no release, so the snapshots cannot be hidden. */
  snapshotsOnly: boolean;
  onIncludesSnapshotsChange: (include: boolean) => void;
  onChange: (version: string) => void;
};

/** The game version, with the switch for snapshots at the top of the list. */
export const GameVersionSelect: Component<GameVersionSelectProps> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <VirtualizedVersionSelect<Version>
      placeholder={props.placeholder}
      disabled={props.disabled}
      options={props.versions}
      value={props.versions.find((version) => version.id === props.value)}
      onChange={(version) => {
        if (version) {
          props.onChange(version.id);
        }
      }}
      optionContent={(version) => (
        <div class='gap-2 flex justify-between'>
          {version.id}
          <Show when={version.type === 'snapshot'}>
            <span class='text-muted-foreground'>
              {t('createInstance.snapshot')}
            </span>
          </Show>
        </div>
      )}
      header={() => (
        <Checkbox
          class='px-3 py-2 text-sm border-b'
          label={t('createInstance.includeSnapshots')}
          checked={props.includesSnapshots}
          disabled={props.snapshotsOnly}
          onChange={props.onIncludesSnapshotsChange}
        />
      )}
    />
  );
};
