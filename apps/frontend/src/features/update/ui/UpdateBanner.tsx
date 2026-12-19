import {
  createMemo,
  Show,
  splitProps,
  type Component,
  type ComponentProps,
} from 'solid-js';

import { SettingsTab, useSettingsSearchParams } from '@/features/settings';
import { useTranslation } from '@/shared/i18n';
import { loadedData } from '@/shared/query';
import { Button, CombinedTooltip } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useCheckUpdate } from '../api/updateQueries';
import { checkIsUpdateAvailable } from '../model/checkIsUpdateAvailable';

export type UpdateBannerProps = ComponentProps<'button'>;

export const UpdateBanner: Component<UpdateBannerProps> = (props) => {
  const [local, others] = splitProps(props, ['class']);

  const [{ t }] = useTranslation();

  const update = useCheckUpdate();

  const isUpdateAvailable = createMemo(() => {
    const data = loadedData(update);

    return data ? checkIsUpdateAvailable(data) : false;
  });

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
