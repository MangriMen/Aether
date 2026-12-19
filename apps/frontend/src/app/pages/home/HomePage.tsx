import type { RouteSectionProps } from '@solidjs/router';
import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { splitProps } from 'solid-js';

import { InstancesPanel } from '@/features/instance-list';
import { useTranslation } from '@/shared/i18n';
import { TitledBlock } from '@/shared/ui-kit';

export type HomePageProps = ComponentProps<'div'> & RouteSectionProps;

export const HomePage: Component<HomePageProps> = (props) => {
  const [local, others] = splitProps(props, [
    'params',
    'location',
    'data',
    'children',
  ]);

  const [{ t }] = useTranslation();

  return (
    <div class='p-page flex size-full flex-col overflow-hidden' {...others}>
      <TitledBlock class='h-full' title={t('home.instances')}>
        <InstancesPanel class='overflow-y-auto' />
      </TitledBlock>
      {local.children}
    </div>
  );
};
