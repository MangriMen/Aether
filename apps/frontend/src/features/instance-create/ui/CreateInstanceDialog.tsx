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

import type {
  CreateInstanceExits,
  TabContentProps,
  TabKey,
} from '../model/tabs';

import { TAB_VALUES, TABS } from '../model/tabs';
import { CreateCustomInstance } from './CreateCustomInstance';
import { ImportInstance } from './ImportInstance';

const TAB_CONTENTS: Record<TabKey, Component<TabContentProps>> = {
  [TABS.Custom]: CreateCustomInstance,
  [TABS.Import]: ImportInstance,
};

export type CreateInstanceDialogProps = DialogRootProps & CreateInstanceExits;

export const CreateInstanceDialog: Component<CreateInstanceDialogProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  // Plain: read by a submit that waits, where a signal write would be held.
  let isDismissed = false;

  const handleOpenChange = (isOpen: boolean) => {
    isDismissed = !isOpen;
    props.onOpenChange?.(isOpen);
  };

  return (
    <Dialog {...props} onOpenChange={handleOpenChange}>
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
          <Separator class='mt-2' />
          <div class='animate-tab-content-wrapper'>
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
                    onOpenChange={handleOpenChange}
                    isDismissed={() => isDismissed}
                    onOpenPlugins={props.onOpenPlugins}
                    onOpenModpacks={props.onOpenModpacks}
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
