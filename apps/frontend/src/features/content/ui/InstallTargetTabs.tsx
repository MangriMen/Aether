import type { Component } from 'solid-js';

import { Show } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Tabs, TabsList, TabsTrigger } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { InstallTargetsOptions } from '../lib/useInstallTargets';

import {
  useInstallTargetTab,
  type InstallTargetTab,
} from '../lib/useInstallTargetTab';
import { DIALOG_BLEED_CLASS } from '../model/dialogBleed';
import { InstallTargetList } from './InstallTargetList';
import { InstallTargetPanel } from './InstallTargetPanel';
import { KnownDependencies } from './KnownDependencies';
import { NewInstanceInstallTab } from './NewInstanceInstallTab';

export type InstallTargetTabsProps = InstallTargetsOptions & {
  onCloseDialog: () => void;
};

const TRIGGER_CLASS = `
  flex-1 data-[orientation=horizontal]:h-8
  [@media(min-height:600px)]:data-[orientation=horizontal]:h-9
`;

/** Where to install: into an instance that is there, or into a new one. */
export const InstallTargetTabs: Component<InstallTargetTabsProps> = (props) => {
  const [{ t }] = useTranslation();
  const { tab, choose, isNewSeen } = useInstallTargetTab();

  return (
    <Tabs
      class='gap-2 [@media(min-height:600px)]:gap-3 flex min-h-0 flex-1 flex-col'
      value={tab()}
      onChange={(value) => choose(value as InstallTargetTab)}
    >
      <TabsList class='h-8 [@media(min-height:600px)]:h-10 w-full shrink-0'>
        <TabsTrigger class={TRIGGER_CLASS} value='existing'>
          {t('content.target.existingTab')}
        </TabsTrigger>
        <TabsTrigger class={TRIGGER_CLASS} value='new'>
          {t('content.target.newTab')}
        </TabsTrigger>
      </TabsList>
      <div class='grid min-h-0 flex-1 grid-cols-1 grid-rows-1'>
        <InstallTargetPanel value='existing' isActive={tab() === 'existing'}>
          <InstallTargetList
            item={props.item}
            version={props.version}
            filters={props.filters}
            manager={props.manager}
            onCloseDialog={() => props.onCloseDialog()}
          />
        </InstallTargetPanel>
        <Show when={isNewSeen()}>
          <InstallTargetPanel
            value='new'
            isActive={tab() === 'new'}
            // The padding of the scroll keeps the focus ring of a field whole.
            class={cn(DIALOG_BLEED_CLASS, 'overflow-y-auto')}
          >
            <NewInstanceInstallTab
              item={props.item}
              version={props.version}
              providerId={props.manager.providerId()}
              onCloseDialog={() => props.onCloseDialog()}
            />
          </InstallTargetPanel>
        </Show>
      </div>
      {/* Of both tabs: below their buttons, out of the form. */}
      <KnownDependencies
        item={props.item}
        version={props.version}
        providerId={props.manager.providerId()}
      />
    </Tabs>
  );
};
