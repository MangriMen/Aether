import type { JSX } from '@solidjs/web';
import type { Accessor } from 'solid-js';

import { Dynamic } from '@solidjs/web';
import { createMemo, For, Show, type Component, omit } from 'solid-js';

import type { ImporterCapabilityEntry } from '@/features/plugins';
import type { TabsProps } from '@/shared/ui-kit';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui-kit';

import type { ImporterTabConfig } from '../model/importerTabConfig';

import { createImporterTab } from './createImporterTab';

export type ImportInstanceViewProps = TabsProps & {
  importers: ImporterCapabilityEntry[];
  footerButtons: (isSubmitting: Accessor<boolean>) => JSX.Element;
  onSubmit?: () => void;
};

export const ImportInstanceView: Component<ImportInstanceViewProps> = (
  props,
) => {
  const others = omit(props, 'importers', 'footerButtons', 'onSubmit', 'class');

  const tabs = createMemo(() => {
    return props.importers.map(createImporterTab) satisfies ImporterTabConfig[];
  });

  return (
    <Show
      when={tabs().length > 1}
      // One importer is not a choice: its form takes the whole width.
      fallback={
        <For each={tabs()}>
          {(tab) => (
            <Dynamic
              component={tab.component}
              footerButtons={props.footerButtons}
              onSubmit={props.onSubmit}
            />
          )}
        </For>
      }
    >
      <Tabs class='gap-4 flex grow' orientation='vertical' {...others}>
        <TabsList class='max-h-max'>
          <For each={tabs()}>
            {(tab) => <TabsTrigger value={tab.value}>{tab.label}</TabsTrigger>}
          </For>
        </TabsList>
        <For each={tabs()}>
          {(tab) => (
            <TabsContent
              class='flex-1 overflow-hidden'
              value={tab.value}
              as={tab.component}
              footerButtons={props.footerButtons}
              onSubmit={props.onSubmit}
            />
          )}
        </For>
      </Tabs>
    </Show>
  );
};
