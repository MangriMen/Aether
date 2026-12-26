import IconMdiHammer from '~icons/mdi/hammer';
import { createMemo, type Component } from 'solid-js';

import {
  isInstallRunning,
  useInstallInstance,
  type Instance,
} from '@/features/instance';
import { askConfirmation } from '@/shared/dialogs';
import { useTranslation } from '@/shared/i18n';
import { Button, Image, LabeledField } from '@/shared/ui-kit';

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
            onClick={() => void handleRepair()}
            disabled={isRepairBlocked()}
          >
            {t('common.repair')}
          </Button>
        </div>
      </div>
    </LabeledField>
  );
};
