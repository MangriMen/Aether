import type { Component } from 'solid-js';

import { useQueryClient } from '@tanstack/solid-query';
import { For, createMemo, onSettled } from 'solid-js';

import {
  DEFAULT_SETTINGS_TAB,
  resolveSettingsTab,
  settingsCache,
  SettingsTab,
  useDeveloperMode,
} from '@/features/settings';
import { UpdateBadge } from '@/features/update';
import { useTranslation } from '@/shared/i18n';
import {
  SettingsTabsContent,
  SettingsTabsList,
  SettingsTabsTrigger,
} from '@/shared/settings-layout';
import { Button, Tabs } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { SETTINGS_TABS_DEFINITION } from './settingsTabs';
import { VersionInfo } from './VersionInfo';

export type SettingsViewProps = {
  class?: string;
  tab?: SettingsTab;
  onChangeTab?: (tab: SettingsTab) => void;
};

export const SettingsView: Component<SettingsViewProps> = (props) => {
  const [{ t }] = useTranslation();

  const currentTab = createMemo(() => props.tab ?? DEFAULT_SETTINGS_TAB);

  const handleChangeTab = (tab: string) => {
    props.onChangeTab?.(resolveSettingsTab(tab) ?? DEFAULT_SETTINGS_TAB);
  };

  const [isDeveloperMode] = useDeveloperMode();

  const tabs = createMemo(() =>
    isDeveloperMode()
      ? SETTINGS_TABS_DEFINITION
      : SETTINGS_TABS_DEFINITION.filter(
          (tab) => tab.value !== SettingsTab.Experimental,
        ),
  );

  const queryClient = useQueryClient();

  // Fetched ahead, so that the memory settings do not wait for it when their tab is opened.
  onSettled(() => {
    void settingsCache.prefetch.maxRam(queryClient);
  });

  return (
    <div class={cn('flex flex-col overflow-hidden', props.class)}>
      <Tabs
        class='p-0.5 flex grow overflow-hidden'
        value={currentTab()}
        onChange={handleChangeTab}
        orientation='vertical'
      >
        <div class='w-56 pb-6 flex flex-col'>
          <SettingsTabsList class='w-full'>
            <For each={tabs()}>
              {(tab) => (
                <SettingsTabsTrigger
                  value={tab.value}
                  as={Button}
                  class='h-auto'
                  variant={null}
                  leadingIcon={tab.icon}
                  children={
                    <span class='overflow-hidden text-ellipsis'>
                      <UpdateBadge
                        class='inset-y-0 right-2 absolute my-auto'
                        isAbleToShow={tab.value === SettingsTab.Update}
                      />
                      {t(`settings.tab.${tab.label}`)}
                    </span>
                  }
                />
              )}
            </For>
          </SettingsTabsList>

          <VersionInfo class='pl-6 text-sm mt-auto self-start' />
        </div>

        <For each={tabs()}>
          {(tabContent) => (
            <SettingsTabsContent
              value={tabContent.value}
              as={tabContent.component}
            />
          )}
        </For>
      </Tabs>
    </div>
  );
};
