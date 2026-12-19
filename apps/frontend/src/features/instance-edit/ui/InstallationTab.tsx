import type { ComponentProps } from '@solidjs/web';

import IconMdiHammer from '~icons/mdi/hammer';
import {
  createMemo,
  createSignal,
  Show,
  splitProps,
  type Component,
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
  const [local, others] = splitProps(props, ['instance', 'class']);

  const [{ t }] = useTranslation();

  const { mutateAsync: installInstance } = useInstallInstance();
  const { mutateAsync: updateInstance } = useUpdateInstance();

  const handleUpdate = async () => {
    await updateInstance(local.instance.id).catch((error: unknown) => {
      // Called off by the user: nothing failed.
      if (!isCancelledError(error)) {
        logError(error);
      }
    });
  };

  const [showRepairDialog, setShowRepairDialog] = createSignal(false);

  const handleRepair = async () => {
    setShowRepairDialog(false);

    // The dialog stays mounted while it closes: a second click must not start another install.
    if (isRepairBlocked()) {
      return;
    }

    await installInstance({ id: local.instance.id, force: true }).catch(
      logError,
    );
  };

  const isInstalling = createMemo(
    () => local.instance.installStage !== 'installed',
  );

  // A not installed instance is what repair is for; only a running install blocks it.
  const isRepairBlocked = createMemo(
    () =>
      local.instance.installStage === 'installing' ||
      local.instance.installStage === 'pack_installing',
  );

  const content = useContent(() => instanceToContentGetParams(local.instance));

  const versions = useContentVersions(() => {
    const packInfo = local.instance.packInfo;

    if (!packInfo) {
      return;
    }

    return {
      contentId: packInfo.modpackId,
      providerId: packInfo.providerId,
    };
  });

  const currentVersion = createMemo(() =>
    versions.data?.find((v) => local.instance.packInfo?.version === v.id),
  );

  return (
    <div class={cn('gap-2 flex flex-col', local.class)} {...others}>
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
              Minecraft {local.instance.gameVersion}
            </div>
            <div class='capitalize'>
              {local.instance.loader}&nbsp;{local.instance.loaderVersion}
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

      <Show when={local.instance.packInfo}>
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
              <Image class='size-12 p-1' src={content.data?.iconUrl} />

              <div class='flex flex-col'>
                <span class='text-base font-medium capitalize'>
                  <Show
                    when={!content.isLoading}
                    fallback={
                      <Skeleton
                        class='rounded-sm w-full'
                        height={18}
                        width={128}
                      />
                    }
                  >
                    {content.data?.name ?? packInfo().modpackId}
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
