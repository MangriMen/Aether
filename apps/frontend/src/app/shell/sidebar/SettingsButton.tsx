import type { Component } from 'solid-js';

import IconMdiCog from '~icons/mdi/cog';

import { useSettingsSearchParams } from '@/features/settings';
import { UpdateBadge, useAvailableUpdate } from '@/features/update';
import { useTranslation } from '@/shared/i18n';

import { SidebarButton } from './SidebarButton';

export const SettingsButton: Component = () => {
  const [{ t }] = useTranslation();

  const { isUpdateAvailable } = useAvailableUpdate();

  const { open: openSettings } = useSettingsSearchParams();

  return (
    <SidebarButton
      label={
        isUpdateAvailable()
          ? `${t('settings.title')} (${t('settings.updateAvailable')})`
          : t('settings.title')
      }
      text={t('settings.title')}
      onClick={() => openSettings()}
    >
      <UpdateBadge class='top-1 right-2 absolute' />
      <IconMdiCog />
    </SidebarButton>
  );
};
