import type { Component } from 'solid-js';

import { Show } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { LabeledField, LoadError } from '@/shared/ui-kit';

import type { createInstanceSelection } from '../lib/createInstanceSelection';

import { GameVersionSelect } from './GameVersionSelect';
import { LoaderVersionSelect } from './LoaderVersionSelect';

export type CreateInstanceVersionFieldsProps = {
  selection: ReturnType<typeof createInstanceSelection>;
};

/** The game version and the loader version side by side. */
export const CreateInstanceVersionFields: Component<
  CreateInstanceVersionFieldsProps
> = (props) => {
  const [{ t }] = useTranslation();

  return (
    // The error takes the place of the lists it left empty: there is no room for both.
    <Show
      when={!props.selection.hasLoadError()}
      fallback={
        <LoadError variant='inline' onRetry={() => props.selection.retry()} />
      }
    >
      <div class='gap-3 grid grid-cols-2'>
        <LabeledField label={t('common.gameVersion')}>
          <GameVersionSelect
            versions={props.selection.gameVersions()}
            allVersions={props.selection.availableVersions()}
            value={props.selection.gameVersion().id}
            placeholder={
              props.selection.isLoading()
                ? (t('common.loading') ?? '')
                : (t('createInstance.gameVersionPlaceholder') ?? '')
            }
            disabled={props.selection.isLoading()}
            includesSnapshots={props.selection.includesSnapshots()}
            snapshotsOnly={props.selection.hasOnlySnapshots()}
            onIncludesSnapshotsChange={(include) =>
              props.selection.setIncludesSnapshots(include)
            }
            onChange={(version) => props.selection.selectGameVersion(version)}
          />
        </LabeledField>
        <LabeledField label={t('createInstance.loaderVersion')}>
          <LoaderVersionSelect
            loader={props.selection.loader()}
            versions={props.selection.loaderVersions()}
            value={props.selection.loaderVersion()}
            disabled={props.selection.gameVersion().id === undefined}
            onChange={(value) => props.selection.selectLoaderVersion(value)}
          />
        </LabeledField>
      </div>
    </Show>
  );
};
