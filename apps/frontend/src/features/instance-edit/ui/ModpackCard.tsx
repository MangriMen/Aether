import { createMemo, Show, type Component } from 'solid-js';

import {
  instanceToContentGetParams,
  useContent,
  useContentVersions,
} from '@/features/content';
import {
  getLaunchControl,
  usePackUpdate,
  useRunningInstancesContext,
  type Instance,
} from '@/features/instance';
import { showPackFiles, usePackFiles } from '@/features/instance-pack';
import { useTranslation } from '@/shared/i18n';
import { SettingsEntry, SettingsGroup } from '@/shared/settings-layout';
import { Button, Image } from '@/shared/ui-kit';

import { usePackInstall } from '../lib/usePackInstall';
import { ModpackSummary } from './ModpackSummary';
import { ModpackSummaryAction } from './ModpackSummaryAction';
import { PackVersionsDialog } from './PackVersionsDialog';

export type ModpackCardProps = {
  instance: Instance;
  packInfo: NonNullable<Instance['packInfo']>;
};

/** The pack the instance was made from, with its update. */
export const ModpackCard: Component<ModpackCardProps> = (props) => {
  const [{ t }] = useTranslation();
  const [, { get: getRunning }] = useRunningInstancesContext();

  const content = useContent(() => instanceToContentGetParams(props.instance));

  const versions = useContentVersions(() =>
    instanceToContentGetParams(props.instance),
  );

  const findVersion = (id: string) => versions.data()?.find((v) => v.id === id);

  const currentVersion = createMemo(() => findVersion(props.packInfo.version));

  const check = usePackUpdate(() => props.instance);

  const packFiles = usePackFiles(() => props.instance.id);

  const isBlocked = createMemo(
    () =>
      getLaunchControl(
        props.instance.installStage,
        getRunning(props.instance.id),
      ) !== 'play',
  );

  const isUpToDate = () => check.data()?.status === 'up_to_date';

  const status = createMemo(() => {
    const found = check.data();

    if (found?.status === 'up_to_date') {
      return t('instance.instanceSettings.latestVersion');
    }

    if (found?.status === 'available') {
      return t('instance.instanceSettings.versionAvailable', {
        version:
          found.versionName ??
          findVersion(found.versionId)?.versionNumber ??
          found.versionId,
      });
    }
  });

  // A failed check still tells that the pack is installed by version. The versions of a pack its
  // plugin updates are the plugin's to choose.
  const canChooseVersion = () => {
    const found = check.data();

    return found ? found.status !== 'unknown' : check.isFailed();
  };

  const install = usePackInstall({
    instance: () => props.instance,
    installedId: () => props.packInfo.version,
    found: () => check.data(),
    findVersion,
    isBlocked,
  });

  return (
    <SettingsGroup>
      <SettingsEntry title={t('instance.instanceSettings.modpack')}>
        {/* The buttons wrap under the texts when the pane is narrow. */}
        <div class='gap-3 text-sm flex w-full flex-wrap items-center'>
          <Image class='size-12 p-1' src={content.data()?.iconUrl} />

          <ModpackSummary
            name={content.data()?.name ?? props.packInfo.modpackId}
            isNameLoading={content.isLoading()}
            version={currentVersion()?.versionNumber ?? props.packInfo.version}
            status={status()}
            isCheckFailed={check.isFailed()}
            onRetryCheck={check.refetch}
            packFilesCount={packFiles.data()?.length}
            onShowPackFiles={() => showPackFiles(props.instance.id)}
          >
            {/* Whether there are any, the plugin tells only when the user asks. */}
            <Show when={check.data()?.status === 'unknown'}>
              <ModpackSummaryAction
                disabled={isBlocked() || install.listingFor() !== undefined}
                loading={install.listingFor() === 'choice'}
                onClick={install.handleChooseOptionalFiles}
              >
                {t('instance.optionalFiles.title')}
              </ModpackSummaryAction>
            </Show>
          </ModpackSummary>
          <div class='gap-1 ml-auto flex shrink-0 items-center'>
            <Show when={canChooseVersion()}>
              <Button
                size='sm'
                variant='ghost'
                onClick={() => install.setIsChoosingVersion(true)}
                disabled={isBlocked()}
              >
                {t('instance.instanceSettings.chooseVersion')}
              </Button>
            </Show>
            <Button
              size='sm'
              variant='ghost'
              onClick={install.handleUpdate}
              // Until the answer comes there is no version to ask about.
              disabled={
                isBlocked() ||
                check.isPending() ||
                install.listingFor() !== undefined
              }
              loading={install.listingFor() === 'update'}
            >
              {isUpToDate()
                ? t('instance.instanceSettings.reinstall')
                : t('common.update')}
            </Button>
          </div>
          <PackVersionsDialog
            open={install.isChoosingVersion()}
            onOpenChange={install.setIsChoosingVersion}
            instance={props.instance}
            installedId={props.packInfo.version}
            blocked={isBlocked()}
            onChoose={install.handleChoose}
          />
        </div>
      </SettingsEntry>
    </SettingsGroup>
  );
};
