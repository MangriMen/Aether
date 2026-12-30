import type { Component } from 'solid-js';

import IconMdiPlus from '~icons/mdi/plus';

import { useOpenCreateInstance } from '@/features/instance-create';
import { useTranslation } from '@/shared/i18n';

import { SidebarButton } from './SidebarButton';

export const CreateInstanceButton: Component = () => {
  const [{ t }] = useTranslation();

  const openCreateInstance = useOpenCreateInstance();

  return (
    <SidebarButton
      label={t('common.createInstance')}
      // Grey: a screen has one main button, and it is not this one.
      variant='secondary'
      onClick={openCreateInstance}
    >
      <IconMdiPlus />
    </SidebarButton>
  );
};
