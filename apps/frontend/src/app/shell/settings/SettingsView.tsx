import type { Component } from 'solid-js';

import { useQueryClient } from '@tanstack/solid-query';
import { For, Show, createMemo, onSettled } from 'solid-js';

import {
  DEFAULT_SETTINGS_TAB,
  resolveSettingsTab,
  settingsCache,
  SettingsTab,
  useDeveloperMode,
  VersionInfo,
} from '@/features/settings';
import { UpdateBadge } from '@/features/update';
import { useTranslation } from '@/shared/i18n';
import {
  SettingsTabsColumn,
  SettingsTabsContent,
  SettingsTabsTrigger,
} from '@/shared/settings-layout';
import { Tabs } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { SETTINGS_TABS_DEFINITION } from './settingsTabs';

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
    <div class={cn('min-h-0 flex flex-col overflow-hidden', props.class)}>
      <Tabs
        class='min-h-0 flex grow overflow-hidden'
        value={currentTab()}
        onChange={handleChangeTab}
        orientation='vertical'
      >
        <SettingsTabsColumn
          class='mb-4'
          footer={<VersionInfo class='pt-2 pl-3 text-sm w-max' />}
        >
          <For each={tabs()}>
            {(tab) => (
              <SettingsTabsTrigger
                value={tab.value}
                icon={tab.icon}
                label={t(`settings.tab.${tab.label}`)}
                badge={
                  <Show when={tab.value === SettingsTab.Update}>
                    <UpdateBadge />
                  </Show>
                }
              />
            )}
          </For>
        </SettingsTabsColumn>

        <For each={tabs()}>
          {(tabContent) => (
            <SettingsTabsContent
              value={tabContent.value}
              as={tabContent.component}
              // The pane pads itself wider on a wide screen.
              class='md:pl-4'
            />
          )}
        </For>
      </Tabs>
    </div>
  );
};
