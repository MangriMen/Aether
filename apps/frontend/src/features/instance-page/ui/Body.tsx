import { useSearchParams } from '@solidjs/router';
import { type Component, createEffect, createSignal, omit } from 'solid-js';

import type { Instance } from '@/features/instance';
import type { TabsProps } from '@/shared/ui-kit';

import { InstanceLogsTab } from '@/features/instance-logs';
import { useTranslation } from '@/shared/i18n';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { InstancePageTabs } from '../model/tabs';
import { ContentTab } from './ContentTab';

export type BodyProps = TabsProps & {
  instance: Instance;
  instancePath?: string;
};

export const Body: Component<BodyProps> = (props) => {
  const others = omit(props, 'instance', 'instancePath', 'class');

  const [{ t }] = useTranslation();

  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = createSignal(InstancePageTabs.Content);
  // The place beside the tabs, for the controls of the one that is open.
  const [controlsSlot, setControlsSlot] = createSignal<HTMLElement>();

  // A one-time request, dropped from the URL: going back must not switch the tab again.
  createEffect(
    () => searchParams.tab,
    (requested) => {
      if (requested === InstancePageTabs.Logs) {
        setTab(requested);
        setSearchParams({ tab: undefined }, { replace: true });
      }
    },
  );

  return (
    <Tabs
      class={cn('flex min-h-0 flex-1 flex-col overflow-hidden', props.class)}
      value={tab()}
      onChange={setTab}
      {...others}
    >
      <div class='gap-2 flex items-center'>
        <TabsList class='shrink-0'>
          <TabsTrigger value={InstancePageTabs.Content}>
            {t('instance.content')}
          </TabsTrigger>
          <TabsTrigger value={InstancePageTabs.Logs}>
            {t('logs.title')}
          </TabsTrigger>
        </TabsList>
        <div ref={setControlsSlot} class='min-w-0 flex-1' />
      </div>
      <TabsContent
        value={InstancePageTabs.Content}
        as={ContentTab}
        class='flex-1 overflow-y-auto'
        instance={props.instance}
        instancePath={props.instancePath}
        controlsSlot={controlsSlot()}
      />
      <TabsContent
        value={InstancePageTabs.Logs}
        as={InstanceLogsTab}
        class='min-h-0 flex-1'
        instance={props.instance}
        instancePath={props.instancePath}
      />
    </Tabs>
  );
};
