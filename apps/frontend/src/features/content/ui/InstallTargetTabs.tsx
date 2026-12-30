import type { Component } from 'solid-js';

import { createMemo, createSignal, Show } from 'solid-js';

import { useInstances } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { InstallTargetsOptions } from '../lib/useInstallTargets';

import { InstallTargetList } from './InstallTargetList';
import { NewInstanceInstallTab } from './NewInstanceInstallTab';

export type InstallTargetTabsProps = InstallTargetsOptions & {
  onCloseDialog: () => void;
};

type TargetTab = 'existing' | 'new';

/** Both panels lie in one cell, so the dialog is of one size on either of them. */
const PANEL_CLASS = 'col-start-1 row-start-1 mt-0! flex min-h-0 flex-col';

/** Where to install: into an instance that is there, or into a new one. */
export const InstallTargetTabs: Component<InstallTargetTabsProps> = (props) => {
  const [{ t }] = useTranslation();
  const instances = useInstances();

  const [chosen, choose] = createSignal<TargetTab>();

  // Decided once, with the first answer: an instance that appears later does not move the user.
  const settled = createMemo<TargetTab | undefined>((previous) => {
    const count = instances.data()?.length;

    if (chosen() || previous) {
      return chosen() ?? previous;
    }

    if (count === undefined) {
      return undefined;
    }

    return count === 0 ? 'new' : 'existing';
  });

  const tab = () => settled() ?? 'existing';

  // The form asks for the manifests: not before its tab is seen, and it keeps its input after.
  const isNewSeen = createMemo<boolean>(
    (previous) => Boolean(previous) || tab() === 'new',
  );

  return (
    <Tabs
      class='gap-3 flex min-h-0 flex-1 flex-col'
      value={tab()}
      onChange={(value) => choose(value as TargetTab)}
    >
      <TabsList class='w-full shrink-0'>
        <TabsTrigger class='flex-1' value='existing'>
          {t('content.target.existingTab')}
        </TabsTrigger>
        <TabsTrigger class='flex-1' value='new'>
          {t('content.target.newTab')}
        </TabsTrigger>
      </TabsList>
      <div class='grid min-h-0 flex-1 grid-cols-1 grid-rows-1'>
        <TabsContent
          forceMount
          value='existing'
          tabindex={-1}
          class={cn(PANEL_CLASS, { invisible: tab() !== 'existing' })}
          inert={tab() !== 'existing'}
        >
          <InstallTargetList
            item={props.item}
            version={props.version}
            filters={props.filters}
            manager={props.manager}
            onCloseDialog={() => props.onCloseDialog()}
          />
        </TabsContent>
        <Show when={isNewSeen()}>
          <TabsContent
            forceMount
            value='new'
            tabindex={-1}
            // The padding of the scroll keeps the focus ring of a field whole.
            class={cn(PANEL_CLASS, '-mx-6 px-6 overflow-y-auto', {
              invisible: tab() !== 'new',
            })}
            inert={tab() !== 'new'}
          >
            <NewInstanceInstallTab
              item={props.item}
              version={props.version}
              providerId={props.manager.providerId()}
              onCloseDialog={() => props.onCloseDialog()}
            />
          </TabsContent>
        </Show>
      </div>
    </Tabs>
  );
};
