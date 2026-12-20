import { type Component, omit } from 'solid-js';

import type { Instance } from '@/features/instance';
import type { TabsProps } from '@/shared/ui-kit';

import { InstanceLogsTab } from '@/features/instance-logs';
import { useTranslation } from '@/shared/i18n';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { InstanceContentTabs } from '../model/content';
import { ContentTab } from './ContentTab';

export type BodyProps = TabsProps & {
  instance: Instance;
  instancePath?: string;
};

export const Body: Component<BodyProps> = (props) => {
  const others = omit(props, 'instance', 'instancePath', 'class');

  const [{ t }] = useTranslation();

  return (
    <Tabs
      class={cn(
        'p-0.5 flex min-h-0 flex-1 flex-col overflow-hidden',
        props.class,
      )}
      defaultValue={InstanceContentTabs.Content}
      {...others}
    >
      <TabsList class='p-0 self-start'>
        <TabsTrigger value={InstanceContentTabs.Content}>
          {t('instance.content')}
        </TabsTrigger>
        <TabsTrigger value={InstanceContentTabs.Logs}>
          {t('logs.title')}
        </TabsTrigger>
      </TabsList>
      <TabsContent
        value={InstanceContentTabs.Content}
        as={ContentTab}
        class='flex-1 overflow-y-auto'
        instance={props.instance}
        instancePath={props.instancePath}
      />
      <TabsContent
        value={InstanceContentTabs.Logs}
        as={InstanceLogsTab}
        class='min-h-0 flex-1'
        instance={props.instance}
        instancePath={props.instancePath}
      />
    </Tabs>
  );
};
