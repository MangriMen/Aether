import type { ComponentProps } from '@solidjs/web';

import { Show, splitProps, type Component } from 'solid-js';

import { SettingsTab, useSettingsSearchParams } from '@/features/settings';
import { useTranslation } from '@/shared/i18n';
import { Button, CombinedTooltip } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useAvailableUpdate } from '../lib/useAvailableUpdate';

export type UpdateBannerProps = ComponentProps<'button'>;

export const UpdateBanner: Component<UpdateBannerProps> = (props) => {
  const [local, others] = splitProps(props, ['class']);

  const [{ t }] = useTranslation();

  const { isUpdateAvailable } = useAvailableUpdate();

  const { open } = useSettingsSearchParams();

  const handleGoToUpdate = () => {
    open(SettingsTab.Update);
  };

  return (
    <Show when={isUpdateAvailable()}>
      <CombinedTooltip
        label={t('settings.goToUpdatePage')}
        as={Button}
        class={cn('border-primary bg-primary/40 mt-auto border', local.class)}
        onClick={handleGoToUpdate}
        size='sm'
        {...others}
      >
        {t('settings.updateAvailable')}
      </CombinedTooltip>
    </Show>
  );
};
