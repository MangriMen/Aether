import IconMdiDownload from '~icons/mdi/download';
import { Show, type Component } from 'solid-js';

import { useInstallInstance, type Instance } from '@/features/instance';
import { useAskedPackUpdate } from '@/features/instance-pack';
import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';

export type NotInstalledNoticeProps = { instance: Instance };

/**
 * Says why playing and adding content are blocked, and offers the way out: the install of the
 * game, or going on with a modpack whose install was interrupted.
 */
export const NotInstalledNotice: Component<NotInstalledNoticeProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  const install = useInstallInstance();
  const update = useAskedPackUpdate();

  // Of both: the stage hides the notice only once the backend reports it.
  const isInstalling = () => install.isPending || update.isUpdating();
  const isListing = () => update.listingFor(props.instance.id) !== undefined;
  const isBusy = () => isInstalling() || isListing();

  const handleInstall = () => {
    if (!isBusy()) {
      void install.mutate({ id: props.instance.id });
    }
  };

  const handleContinue = () => {
    if (!isBusy()) {
      void update.resumePack(props.instance.id);
    }
  };

  return (
    <div class='gap-3 rounded-lg bg-surface p-3 flex items-center border'>
      <div class='flex flex-col'>
        <div class='font-medium'>
          {props.instance.packPending
            ? t('instance.packInterruptedTitle')
            : t('instance.notInstalledTitle')}
        </div>
        <div class='text-muted-foreground'>
          {props.instance.packPending
            ? t('instance.packInterruptedDescription')
            : t('instance.notInstalledDescription')}
        </div>
      </div>
      <div class='gap-2 ml-auto flex shrink-0 items-center'>
        <Show
          when={props.instance.packPending}
          fallback={
            <Button
              leadingIcon={IconMdiDownload}
              disabled={isBusy()}
              onClick={handleInstall}
            >
              {t('common.install')}
            </Button>
          }
        >
          <Button variant='ghost' disabled={isBusy()} onClick={handleInstall}>
            {t('instance.packInterruptedGameOnly')}
          </Button>
          <Button
            leadingIcon={IconMdiDownload}
            disabled={isInstalling()}
            loading={isListing()}
            onClick={handleContinue}
          >
            {t('instance.packInterruptedContinue')}
          </Button>
        </Show>
      </div>
    </div>
  );
};
