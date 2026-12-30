import IconMdiHammer from '~icons/mdi/hammer';
import { createMemo, type Component } from 'solid-js';

import {
  isInstallRunning,
  useInstallInstance,
  type Instance,
} from '@/features/instance';
import { MOD_LOADER_NAMES } from '@/features/minecraft';
import { askConfirmation } from '@/shared/dialogs';
import { useTranslation } from '@/shared/i18n';
import { SettingsEntry, SettingsGroup } from '@/shared/settings-layout';
import { Button, Image } from '@/shared/ui-kit';

export type RepairCardProps = { instance: Instance };

/** The installed game and loader, with the repair of their files. */
export const RepairCard: Component<RepairCardProps> = (props) => {
  const [{ t }] = useTranslation();

  const { mutate: installInstance } = useInstallInstance();

  // A not installed instance is what repair is for. A running install blocks it, and so does a
  // pack that was not delivered: repair brings back only the game.
  const isRepairBlocked = createMemo(
    () =>
      isInstallRunning(props.instance.installStage) ||
      props.instance.packPending,
  );

  const handleRepair = async () => {
    const id = props.instance.id;
    const allowed = await askConfirmation({
      header: t('instance.instanceSettings.repairTitle'),
      description: t('instance.instanceSettings.repairDescription'),
      allow: t('common.repair'),
      deny: t('common.cancel'),
      destructive: true,
    });

    // An install may have started while the question was open.
    if (!allowed || isRepairBlocked()) {
      return;
    }

    void installInstance({ id, force: true });
  };

  return (
    <SettingsGroup>
      <SettingsEntry
        title={
          // Not `isInstalled`: a repair of an installed instance is an install too.
          props.instance.installStage === 'not_installed'
            ? t('instance.instanceSettings.notInstalledYet')
            : t('instance.instanceSettings.currentlyInstalled')
        }
      >
        <div class='gap-3 text-sm flex w-full items-center'>
          <Image class='size-12 p-1' />
          <div class='min-w-0 flex flex-col'>
            <div class='font-medium'>
              Minecraft {props.instance.gameVersion}
            </div>
            <div class='text-muted-foreground'>
              {MOD_LOADER_NAMES[props.instance.loader]}&nbsp;
              {props.instance.loaderVersion}
            </div>
          </div>
          <Button
            class='ml-auto'
            size='sm'
            variant='ghostWarning'
            leadingIcon={IconMdiHammer}
            onClick={() => void handleRepair()}
            disabled={isRepairBlocked()}
          >
            {t('common.repair')}
          </Button>
        </div>
      </SettingsEntry>
    </SettingsGroup>
  );
};
