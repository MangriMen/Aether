import IconMdiDownload from '~icons/mdi/download';
import { type Component } from 'solid-js';

import { useInstallInstance, type Instance } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';

export type NotInstalledNoticeProps = { instance: Instance };

/** Says why playing and adding content are blocked, and offers the install. */
export const NotInstalledNotice: Component<NotInstalledNoticeProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  const install = useInstallInstance();

  const handleInstall = () => {
    // The stage hides the notice only once the backend reports it.
    if (install.isPending) {
      return;
    }

    void install.mutate({ id: props.instance.id });
  };

  return (
    <div class='gap-3 rounded-md bg-card/card p-3 flex items-center'>
      <div class='flex flex-col'>
        <div class='font-medium'>{t('instance.notInstalledTitle')}</div>
        <div class='text-muted-foreground'>
          {t('instance.notInstalledDescription')}
        </div>
      </div>
      <Button
        class='ml-auto'
        leadingIcon={IconMdiDownload}
        disabled={install.isPending}
        onClick={handleInstall}
      >
        {t('common.install')}
      </Button>
    </div>
  );
};
