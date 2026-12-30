import type { DialogRootProps } from '@kobalte/core/dialog';

import { Dynamic } from '@solidjs/web';
import { For, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Separator,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/shared/ui-kit';

import type { TabContentProps, TabKey } from '../model/tabs';

import { TAB_VALUES, TABS } from '../model/tabs';
import { CreateCustomInstance } from './CreateCustomInstance';
import { ImportInstance } from './ImportInstance';

const TAB_CONTENTS: Record<TabKey, Component<TabContentProps>> = {
  [TABS.Custom]: CreateCustomInstance,
  [TABS.Import]: ImportInstance,
};

export const CreateInstanceDialog: Component<DialogRootProps> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <Dialog {...props}>
      <DialogContent class='max-w-180'>
        <Tabs defaultValue={TABS.Custom}>
          {/* One row with the title: the form has to fit into the lowest window. */}
          <DialogHeader class='gap-4 pr-8 flex-row items-center justify-between space-y-0'>
            <DialogTitle>{t('createInstance.title')}</DialogTitle>
            <TabsList>
              <For each={TAB_VALUES}>
                {(tabValue) => (
                  <TabsTrigger value={tabValue}>
                    {t(`createInstance.${tabValue}`)}
                  </TabsTrigger>
                )}
              </For>
            </TabsList>
          </DialogHeader>
          <Separator class='mt-3 mb-2' />
          <div class='animate-tab-content-wrapper'>
            <For each={TAB_VALUES}>
              {(tabValue) => (
                <TabsContent
                  forceMount
                  // The hidden tab keeps its height, so both are as high as the taller one.
                  class='animate-tab-content flex max-h-none flex-col'
                  value={tabValue}
                  tabindex={-1}
                >
                  <Dynamic
                    class='grow'
                    component={TAB_CONTENTS[tabValue]}
                    onOpenChange={props.onOpenChange}
                  />
                </TabsContent>
              )}
            </For>
          </div>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
};
