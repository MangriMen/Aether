import type { JSX } from '@solidjs/web';
import type { Accessor } from 'solid-js';

import { createMemo, For, splitProps, type Component } from 'solid-js';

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
  const [local, others] = splitProps(props, [
    'importers',
    'footerButtons',
    'onSubmit',
    'class',
  ]);

  const tabs = createMemo(() => {
    return local.importers.map(createImporterTab) satisfies ImporterTabConfig[];
  });

  return (
    <Tabs class='gap-4 flex grow' orientation='vertical' {...others}>
      <TabsList class='max-h-max'>
        <For each={tabs()}>
          {(tab) => <TabsTrigger value={tab.value}>{tab.label}</TabsTrigger>}
        </For>
      </TabsList>
      <For each={tabs()}>
        {(tab) => (
          <TabsContent
            class='p-0.5 flex-1 overflow-hidden'
            value={tab.value}
            as={tab.component}
            footerButtons={local.footerButtons}
            onSubmit={local.onSubmit}
          />
        )}
      </For>
    </Tabs>
  );
};
