import type { Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { useScrollMemory } from '@/shared/scroll-memory';

import { InstancesPanel } from './InstancesPanel';

export const InstanceListPage: Component = () => {
  const [{ t }] = useTranslation();
  const { ref: scrollerRef } = useScrollMemory();

  return (
    <div class='px-page flex size-full flex-col overflow-hidden'>
      {/* For screen readers: the list of cards needs no visible title. */}
      <h2 class='sr-only'>{t('home.instances')}</h2>
      <InstancesPanel class='page-end flex-1' scrollerRef={scrollerRef} />
    </div>
  );
};
