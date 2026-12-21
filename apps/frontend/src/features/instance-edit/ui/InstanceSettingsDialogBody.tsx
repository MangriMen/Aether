import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';

import { For, omit, Show } from 'solid-js';

import type { TabsProps } from '@/shared/ui-kit';

import { useEditInstance, type Instance } from '@/features/instance';
import {
  DefaultInstanceSettingsBoundary,
  useDefaultInstanceSettings,
} from '@/features/instance-defaults';
import { useTranslation } from '@/shared/i18n';
import {
  SettingsTabsContent,
  SettingsTabsList,
  SettingsTabsTrigger,
} from '@/shared/settings-layout';
import { Button, Tabs } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import {
  INSTANCE_SETTINGS_TABS_CONTENT,
  INSTANCE_SETTINGS_TABS_TRIGGER,
  InstanceSettingsDialogTabs,
} from '../model/instanceSettingsTabs';

type InstanceSettingsDialogBodyProps<T extends ValidComponent = 'div'> =
  TabsProps<T> & {
    instance: Instance;
  };

const InstanceSettingsDialogBody = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, InstanceSettingsDialogBodyProps<T>>,
) => {
  const others = omit(props, 'instance', 'onChange', 'class');

  const [{ t }] = useTranslation();

  const globalSettings = useDefaultInstanceSettings();

  const editInstance = useEditInstance();

  const handleOnTabChange = (value: string) => {
    props.onChange?.(value);
  };

  return (
    <Tabs
      class={cn('h-98 p-0.5 flex overflow-hidden', props.class)}
      defaultValue={InstanceSettingsDialogTabs.General}
      orientation='vertical'
      onChange={handleOnTabChange}
      {...(others as TabsProps<T>)}
    >
      <SettingsTabsList>
        <For each={INSTANCE_SETTINGS_TABS_TRIGGER}>
          {(tab) => (
            <SettingsTabsTrigger
              value={tab.value}
              as={Button}
              class='h-auto'
              variant={null}
              leadingIcon={tab.icon}
            >
              {t(`instanceSettings.tab.${tab.title}`)}
            </SettingsTabsTrigger>
          )}
        </For>
      </SettingsTabsList>
      <For each={INSTANCE_SETTINGS_TABS_CONTENT}>
        {(tabContent) => {
          const Tab = tabContent.component;

          return (
            <SettingsTabsContent value={tabContent.value} class='pb-6 pr-0.5'>
              {/* Only the tabs that show the inherited values wait for them; their forms take
                  the values once, as they mount. */}
              <Show
                when={tabContent.readsDefaults}
                fallback={
                  <Tab
                    instance={props.instance}
                    editInstance={editInstance.mutate}
                  />
                }
              >
                <DefaultInstanceSettingsBoundary query={globalSettings}>
                  <Tab
                    instance={props.instance}
                    editInstance={editInstance.mutate}
                    defaultSettings={globalSettings.data}
                  />
                </DefaultInstanceSettingsBoundary>
              </Show>
            </SettingsTabsContent>
          );
        }}
      </For>
    </Tabs>
  );
};

export default InstanceSettingsDialogBody;
