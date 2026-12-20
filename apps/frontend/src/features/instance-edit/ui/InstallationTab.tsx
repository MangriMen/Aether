import type { ComponentProps } from '@solidjs/web';

import IconMdiHammer from '~icons/mdi/hammer';
import {
  createMemo,
  createSignal,
  onFlush,
  Show,
  type Component,
  omit,
} from 'solid-js';

import {
  instanceToContentGetParams,
  useContent,
  useContentVersions,
} from '@/features/content';
import { isCancelledError } from '@/features/errors';
import { useInstallInstance, useUpdateInstance } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import { isQueryLoading, loadedData } from '@/shared/query';
import {
  Button,
  CombinedDialog,
  Image,
  LabeledField,
  Skeleton,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { InstanceSettingsTabProps } from '../model/instanceSettingsTabs';

export type InstallationTabProps = ComponentProps<'div'> &
  InstanceSettingsTabProps;

export const InstallationTab: Component<InstallationTabProps> = (props) => {
  const others = omit(props, 'instance', 'class');

  const [{ t }] = useTranslation();

  const { mutate: installInstance } = useInstallInstance();
  const { mutate: updateInstance } = useUpdateInstance();

  const handleUpdate = async () => {
    await updateInstance(props.instance.id).catch((error: unknown) => {
      // Called off by the user: nothing failed.
      if (!isCancelledError(error)) {
        logError(error);
      }
    });
  };

  const [showRepairDialog, setShowRepairDialog] = createSignal(false);

  const handleRepair = async () => {
    // `mutate` holds writes queued before it: without onFlush the dialog stays until the install ends.
    onFlush(() => setShowRepairDialog(false));

    // The dialog stays mounted while it closes: a second click must not start another install.
    if (isRepairBlocked()) {
      return;
    }

    await installInstance({ id: props.instance.id, force: true }).catch(
      logError,
    );
  };

  const isInstalling = createMemo(
    () => props.instance.installStage !== 'installed',
  );

  // A not installed instance is what repair is for; only a running install blocks it.
  const isRepairBlocked = createMemo(
    () =>
      props.instance.installStage === 'installing' ||
      props.instance.installStage === 'pack_installing',
  );

  const content = useContent(() => instanceToContentGetParams(props.instance));

  const versions = useContentVersions(() => {
    const packInfo = props.instance.packInfo;

    if (!packInfo) {
      return;
    }

    return {
      contentId: packInfo.modpackId,
      providerId: packInfo.providerId,
    };
  });

  const currentVersion = createMemo(() =>
    loadedData(versions)?.find(
      (v) => props.instance.packInfo?.version === v.id,
    ),
  );

  return (
    <div class={cn('gap-2 flex flex-col', props.class)} {...others}>
      <LabeledField
        label={
          <span class='text-lg font-medium'>
            {t('instance.instanceSettings.currentlyInstalled')}
          </span>
        }
      >
        <div
          class='
            gap-3 rounded-md bg-card/card p-3 text-muted-foreground flex
            items-center
          '
        >
          <Image class='size-12 p-1' />
          <div class='flex flex-col'>
            <div class='text-base font-medium'>
              Minecraft {props.instance.gameVersion}
            </div>
            <div class='capitalize'>
              {props.instance.loader}&nbsp;{props.instance.loaderVersion}
            </div>
          </div>
          <div class='gap-1 ml-auto flex items-center'>
            <Button
              size='sm'
              variant='ghostWarning'
              leadingIcon={IconMdiHammer}
              onClick={() => setShowRepairDialog(true)}
              disabled={isRepairBlocked()}
            >
              {t('common.repair')}
            </Button>
          </div>
        </div>
      </LabeledField>

      <CombinedDialog
        variant='destructive'
        open={showRepairDialog()}
        onOpenChange={setShowRepairDialog}
        header={t('instance.instanceSettings.repairTitle')}
        description={t('instance.instanceSettings.repairDescription')}
        buttonOkVariant='destructive'
        buttonOkText={t('common.repair')}
        onOk={handleRepair}
        onCancel={() => setShowRepairDialog(false)}
      />

      <Show when={props.instance.packInfo}>
        {(packInfo) => (
          <LabeledField
            label={
              <span class='text-lg font-medium'>
                {t('instance.instanceSettings.modpack')}
              </span>
            }
          >
            <div
              class='
                gap-3 rounded-md bg-card/card p-3 text-muted-foreground flex
                items-center
              '
            >
              <Image class='size-12 p-1' src={loadedData(content)?.iconUrl} />

              <div class='flex flex-col'>
                <span class='text-base font-medium capitalize'>
                  <Show
                    when={!isQueryLoading(content)}
                    fallback={
                      <Skeleton
                        class='rounded-sm w-full'
                        height={18}
                        width={128}
                      />
                    }
                  >
                    {loadedData(content)?.name ?? packInfo().modpackId}
                  </Show>
                </span>
                <span>
                  {currentVersion()?.versionNumber ?? packInfo().version}
                </span>
              </div>
              <div class='gap-1 ml-auto flex items-center'>
                <Button
                  size='sm'
                  variant='ghost'
                  onClick={handleUpdate}
                  disabled={isInstalling()}
                >
                  {t('common.update')}
                </Button>
              </div>
            </div>
          </LabeledField>
        )}
      </Show>
    </div>
  );
};
