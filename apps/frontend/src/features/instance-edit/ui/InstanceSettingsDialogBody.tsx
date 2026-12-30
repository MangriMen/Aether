import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';

import { For, omit, Show, type Accessor } from 'solid-js';

import type { TabsProps } from '@/shared/ui-kit';

import { useEditInstance, type Instance } from '@/features/instance';
import {
  DefaultInstanceSettingsBoundary,
  useDefaultInstanceSettings,
  type DefaultInstanceSettings,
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

export const InstanceSettingsDialogBody = <T extends ValidComponent = 'div'>(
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
      // Shrinks in a low window, where the pane of the chosen tab scrolls.
      class={cn('h-98 min-h-0 flex overflow-hidden', props.class)}
      defaultValue={InstanceSettingsDialogTabs.General}
      orientation='vertical'
      onChange={handleOnTabChange}
      {...(others as TabsProps<T>)}
    >
      {/* Scrolls by itself: the tabs stay in reach in a low window. */}
      <SettingsTabsList class='min-h-0 w-52 gap-0.5 shrink-0 overflow-y-auto'>
        <For each={INSTANCE_SETTINGS_TABS_TRIGGER}>
          {(tab) => (
            <SettingsTabsTrigger
              value={tab.value}
              as={Button}
              class='h-auto shrink-0'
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

          const tab = (defaultSettings?: Accessor<DefaultInstanceSettings>) => (
            <Tab
              instance={props.instance}
              editInstance={editInstance.mutate}
              defaultSettings={defaultSettings?.()}
            />
          );

          return (
            // The rows of a tab lay themselves out by the width of this pane. `relative`: the
            // hidden inputs of checkboxes are absolute, and focusing one that is not held here
            // scrolls the whole window instead of the pane.
            <SettingsTabsContent
              value={tabContent.value}
              class='pl-4 pr-6 pb-6 min-w-0 @container/settings-pane relative'
            >
              {/* Only the tabs that show the inherited values wait for them; their forms take
                  the values once, as they mount. */}
              <Show when={tabContent.readsDefaults} fallback={tab()}>
                <DefaultInstanceSettingsBoundary query={globalSettings}>
                  {tab}
                </DefaultInstanceSettingsBoundary>
              </Show>
            </SettingsTabsContent>
          );
        }}
      </For>
    </Tabs>
  );
};
