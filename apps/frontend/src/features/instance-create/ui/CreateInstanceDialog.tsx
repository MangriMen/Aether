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
    <Dialog {...props} urlBound>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('createInstance.title')}</DialogTitle>
        </DialogHeader>
        <Tabs defaultValue={TABS.Custom}>
          <TabsList>
            <For each={TAB_VALUES}>
              {(tabValue) => (
                <TabsTrigger value={tabValue}>
                  {t(`createInstance.${tabValue}`)}
                </TabsTrigger>
              )}
            </For>
          </TabsList>
          <Separator class='mt-2 mb-4' />
          <div
            class='
              animate-tab-content-wrapper min-h-76.25 p-0.5 flex flex-1 flex-col
            '
          >
            <For each={TAB_VALUES}>
              {(tabValue) => (
                <TabsContent
                  forceMount
                  class='animate-tab-content flex flex-col'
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
