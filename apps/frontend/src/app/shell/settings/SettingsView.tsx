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
  SettingsTabsContent,
  SettingsTabsList,
  SettingsTabsTrigger,
} from '@/shared/settings-layout';
import { Button, Tabs } from '@/shared/ui-kit';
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
        <div class='w-52 pb-4 min-h-0 flex shrink-0 flex-col'>
          {/* Scrolls by itself: the tabs stay in reach in a low window. */}
          <SettingsTabsList class='min-h-0 gap-0.5 w-full overflow-y-auto data-[orientation=vertical]:h-auto'>
            <For each={tabs()}>
              {(tab) => (
                <SettingsTabsTrigger
                  value={tab.value}
                  as={Button}
                  class='h-auto shrink-0'
                  variant={null}
                  leadingIcon={tab.icon}
                  children={
                    <span class='overflow-hidden text-ellipsis'>
                      <Show when={tab.value === SettingsTab.Update}>
                        <UpdateBadge class='inset-y-0 right-2 absolute my-auto' />
                      </Show>
                      {t(`settings.tab.${tab.label}`)}
                    </span>
                  }
                />
              )}
            </For>
          </SettingsTabsList>

          <VersionInfo class='pt-2 pl-3 text-sm mt-auto shrink-0 self-start' />
        </div>

        <For each={tabs()}>
          {(tabContent) => (
            <SettingsTabsContent
              value={tabContent.value}
              as={tabContent.component}
              class='pl-4 md:pl-4 min-w-0'
            />
          )}
        </For>
      </Tabs>
    </div>
  );
};
