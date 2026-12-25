import { useSearchParams } from '@solidjs/router';
import { type Component, createEffect, createSignal, omit } from 'solid-js';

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

  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = createSignal(InstanceContentTabs.Content);

  // A one-time request, dropped from the URL: going back must not switch the tab again.
  createEffect(
    () => searchParams.tab,
    (requested) => {
      if (requested === InstanceContentTabs.Logs) {
        setTab(requested);
        setSearchParams({ tab: undefined }, { replace: true });
      }
    },
  );

  return (
    <Tabs
      class={cn(
        'p-0.5 flex min-h-0 flex-1 flex-col overflow-hidden',
        props.class,
      )}
      value={tab()}
      onChange={setTab}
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
