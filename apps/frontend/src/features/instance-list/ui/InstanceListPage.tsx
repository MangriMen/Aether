import type { Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';

import { InstancesPanel } from './InstancesPanel';

export const InstanceListPage: Component = () => {
  const [{ t }] = useTranslation();

  return (
    <div class='p-page flex size-full flex-col overflow-hidden'>
      {/* For screen readers: the list of cards needs no visible title. */}
      <h2 class='sr-only'>{t('home.instances')}</h2>
      <InstancesPanel class='flex-1' />
    </div>
  );
};
