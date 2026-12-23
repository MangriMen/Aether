import IconMdiHammer from '~icons/mdi/hammer';
import { createMemo, createSignal, onFlush, type Component } from 'solid-js';

import {
  isInstallRunning,
  useInstallInstance,
  type Instance,
} from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { Button, CombinedDialog, Image, LabeledField } from '@/shared/ui-kit';

export type RepairCardProps = { instance: Instance };

/** The installed game and loader, with the repair of their files. */
export const RepairCard: Component<RepairCardProps> = (props) => {
  const [{ t }] = useTranslation();

  const { mutate: installInstance } = useInstallInstance();

  const [showRepairDialog, setShowRepairDialog] = createSignal(false);

  // A not installed instance is what repair is for; only a running install blocks it.
  const isRepairBlocked = createMemo(() =>
    isInstallRunning(props.instance.installStage),
  );

  const handleRepair = () => {
    // `mutate` holds writes queued before it: without onFlush the dialog stays until the install ends.
    onFlush(() => setShowRepairDialog(false));

    // The dialog stays mounted while it closes: a second click must not start another install.
    if (isRepairBlocked()) {
      return;
    }

    void installInstance({ id: props.instance.id, force: true });
  };

  return (
    <>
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
    </>
  );
};
