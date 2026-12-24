import { Dynamic } from '@solidjs/web';
import { createMemo, Errored, For, Loading, merge } from 'solid-js';

import { logError } from '@/shared/log';
import { Dialog, DialogContent, LoadError } from '@/shared/ui-kit';

import { dismissDialog, useGlobalDialog } from './globalDialog';

export const GlobalDialogRenderer = () => {
  const [store] = useGlobalDialog();

  const dialogIds = createMemo(() => Object.keys(store.dialogs));

  return (
    <For each={dialogIds()}>
      {(id) => {
        // Read on each use: showing a dialog again under the same id changes its entry.
        const item = () => store.dialogs[id];

        const finalProps = merge(() => item()?.props || {}, {
          get open() {
            return item()?.open ?? false;
          },
          // Must not read `props`: a change would re-register the ui-kit Dialog, which jumps to
          // the top of the open ones.
          get urlBound() {
            return item()?.urlBound ?? false;
          },
          onOpenChange: (isOpen: boolean) => {
            if (isOpen) {
              item()?.props?.onOpenChange?.(true);
            } else {
              dismissDialog(id);
            }
          },
        });

        // Its own boundaries: a dialog waiting on data or failing to render neither holds nor
        // breaks the others and the page.
        return (
          <Errored
            fallback={(err, reset) => {
              logError(err());

              return (
                <Dialog
                  urlBound={finalProps.urlBound}
                  open={finalProps.open}
                  onOpenChange={finalProps.onOpenChange}
                >
                  <DialogContent>
                    <LoadError onRetry={reset} />
                  </DialogContent>
                </Dialog>
              );
            }}
          >
            <Loading>
              <Dynamic component={item()?.dialog} {...finalProps} />
            </Loading>
          </Errored>
        );
      }}
    </For>
  );
};
