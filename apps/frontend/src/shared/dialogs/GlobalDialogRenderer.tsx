import { Dynamic } from '@solidjs/web';
import { createMemo, For, Loading, merge } from 'solid-js';

import { closeDialog, useGlobalDialog } from './globalDialog';

export const GlobalDialogRenderer = () => {
  const [store] = useGlobalDialog();

  const dialogIds = createMemo(() => Object.keys(store.dialogs));

  return (
    <For each={dialogIds()}>
      {(id) => {
        // Read on each use: showing a dialog again under the same id puts a new entry in place.
        const item = () => store.dialogs[id];

        const finalProps = merge(() => item()?.props || {}, {
          get open() {
            return item()?.open ?? false;
          },
          onOpenChange: (isOpen: boolean) => {
            item()?.props?.onOpenChange?.(isOpen);

            if (!isOpen) {
              closeDialog(id, item()?.preventRemove);
            }
          },
        });

        // Its own boundary: a dialog waiting on data neither holds the others nor the page.
        return (
          <Loading>
            <Dynamic component={item()?.dialog} {...finalProps} />
          </Loading>
        );
      }}
    </For>
  );
};
