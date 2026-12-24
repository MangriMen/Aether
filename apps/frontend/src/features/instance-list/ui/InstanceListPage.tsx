import type { Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { TitledBlock } from '@/shared/ui-kit';

import { InstancesPanel } from './InstancesPanel';

export const InstanceListPage: Component = () => {
  const [{ t }] = useTranslation();

  return (
    <div class='p-page flex size-full flex-col overflow-hidden'>
      <TitledBlock class='h-full' title={t('home.instances')}>
        <InstancesPanel class='overflow-y-auto' />
      </TitledBlock>
    </div>
  );
};
