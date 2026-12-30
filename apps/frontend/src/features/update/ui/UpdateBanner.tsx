import { Show, type Component, omit } from 'solid-js';

import type { KobalteDomProps } from '@/shared/ui-kit';

import { SettingsTab, useSettingsSearchParams } from '@/features/settings';
import { useTranslation } from '@/shared/i18n';
import { Button, CombinedTooltip } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useAvailableUpdate } from '../lib/useAvailableUpdate';

export type UpdateBannerProps = KobalteDomProps<'button'>;

export const UpdateBanner: Component<UpdateBannerProps> = (props) => {
  const others = omit(props, 'class');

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
        // The border takes a pixel: a narrower inset ring keeps the inner focus line at 1 px.
        class={cn(
          'border-primary bg-primary/40 focus-visible:inset-ring-2 mt-auto border',
          props.class,
        )}
        onClick={handleGoToUpdate}
        size='sm'
        {...others}
      >
        {t('settings.updateAvailable')}
      </CombinedTooltip>
    </Show>
  );
};
