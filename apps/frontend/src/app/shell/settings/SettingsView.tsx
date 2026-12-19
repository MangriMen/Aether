import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent, ComponentProps } from '@solidjs/web';

import { For, splitProps, createMemo } from 'solid-js';

import type { TabsProps } from '@/shared/ui-kit';

import {
  DEFAULT_SETTINGS_TAB,
  resolveSettingsTab,
  SettingsTab,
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

import { useOnMountSettingsPage } from './useOnMountSettingsPage';
import { useSettingsPageTabs } from './useSettingsPageTabs';
import { VersionInfo } from './VersionInfo';

export type SettingsViewProps<T extends ValidComponent> = ComponentProps<T> & {
  tab?: SettingsTab;
  isTabListOpen?: boolean;
  onChangeTab?: (tab: SettingsTab) => void;
};

export const SettingsView = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, SettingsViewProps<T>>,
) => {
  const [local, others] = splitProps(props, [
    'tab',
    'onChangeTab',
    'isTabListOpen',
    'class',
  ]);

  const [{ t }] = useTranslation();

  const currentTab = createMemo(() => local.tab ?? DEFAULT_SETTINGS_TAB);

  const handleChangeTab = (tab: string) => {
    local.onChangeTab?.(resolveSettingsTab(tab));
  };

  const tabs = useSettingsPageTabs();

  useOnMountSettingsPage();

  return (
    <div class={cn('flex flex-col overflow-hidden', local.class)} {...others}>
      <Tabs
        class='p-0.5 flex grow overflow-hidden'
        value={currentTab()}
        onChange={handleChangeTab}
        defaultValue={DEFAULT_SETTINGS_TAB}
        orientation='vertical'
        {...(others as TabsProps<T>)}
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
