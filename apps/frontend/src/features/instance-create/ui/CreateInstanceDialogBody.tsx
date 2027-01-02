import { createSignal, For, Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import {
  DialogHeader,
  DialogTitle,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/shared/ui-kit';

import type { TabContentProps, TabKey } from '../model/tabs';

import { createInstanceDraft } from '../lib/createInstanceDraft';
import { createLoaderChoices } from '../lib/createLoaderChoices';
import { TAB_VALUES, TABS } from '../model/tabs';
import { CreateCustomInstance } from './CreateCustomInstance';
import { CreateInstancePreview } from './CreateInstancePreview';
import { ImportInstance } from './ImportInstance';
import { ImportInstancePreview } from './ImportInstancePreview';

export type CreateInstanceDialogBodyProps = Omit<TabContentProps, 'class'>;

/**
 * The two sides of the dialog: what is being made, over the whole height, and the tabs that say
 * how. It is made anew with each opening, and so is what was filled in.
 */
export const CreateInstanceDialogBody: Component<
  CreateInstanceDialogBodyProps
> = (props) => {
  const [{ t }] = useTranslation();

  const choices = createLoaderChoices();
  const draft = createInstanceDraft(() => choices);
  const [tab, setTab] = createSignal<TabKey>(TABS.Custom);

  // The top is the same in any window: its buttons and the title line up with the close button.
  const panelClass =
    'px-3 pt-4.5 pb-3 [@media(min-height:600px)]:px-4 [@media(min-height:600px)]:pb-4';
  const pictureClass = 'size-28 [@media(min-height:600px)]:size-40';

  return (
    <>
      {/* First in the markup, as it is first for the keyboard. */}
      <Show
        when={tab() === TABS.Custom}
        fallback={
          <ImportInstancePreview
            class={panelClass}
            pictureClass={pictureClass}
          />
        }
      >
        <CreateInstancePreview
          draft={draft}
          class={panelClass}
          pictureClass={pictureClass}
        />
      </Show>
      <Tabs
        class='min-h-0 min-w-0 px-6 pt-4.5 pb-4 flex flex-col overflow-y-auto'
        value={tab()}
        onChange={(value: string) => setTab(value as TabKey)}
      >
        {/* One row with the title: the form has to fit into the lowest window. */}
        <DialogHeader class='gap-4 pr-8 flex-row items-center justify-between space-y-0'>
          <DialogTitle>{t('createInstance.title')}</DialogTitle>
          <TabsList class='h-9'>
            <For each={TAB_VALUES}>
              {(tabValue) => (
                <TabsTrigger value={tabValue}>
                  {t(`createInstance.${tabValue}`)}
                </TabsTrigger>
              )}
            </For>
          </TabsList>
        </DialogHeader>
        {/* The tabs clip what leaves them: the room at the sides is for the catalog link, which
            reaches out to put its text on the line of the fields. */}
        <div class='animate-tab-content-wrapper -mx-1 grow'>
          <TabsContent
            forceMount
            class='animate-tab-content px-1 flex flex-col'
            value={TABS.Custom}
            tabindex={-1}
          >
            <CreateCustomInstance class='grow' draft={draft} {...props} />
          </TabsContent>
          <TabsContent
            forceMount
            class='animate-tab-content px-1 flex flex-col'
            value={TABS.Import}
            tabindex={-1}
          >
            <ImportInstance class='grow' {...props} />
          </TabsContent>
        </div>
      </Tabs>
    </>
  );
};
