import type { DialogRootProps } from '@kobalte/core/dialog';

import { Show, type Component, omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui-kit';

import type { InstallTargetsOptions } from '../lib/useInstallTargets';

import { InstallTargetTabs } from './InstallTargetTabs';

export type InstallContentDialogProps = DialogRootProps & InstallTargetsOptions;

export const InstallContentDialog: Component<InstallContentDialogProps> = (
  props,
) => {
  const others = omit(props, 'item', 'version', 'filters', 'manager');

  const [{ t }] = useTranslation();

  return (
    <Dialog {...others}>
      {/* Of one height whatever is listed: nothing jumps under the pointer. */}
      {/* The form of a new instance barely fits a low window: everything around it is tighter there. */}
      <DialogContent
        class='
          gap-2 [@media(min-height:600px)]:gap-3 [--dialog-inset:1rem]
          [@media(min-height:600px)]:[--dialog-inset:1.5rem] p-(--dialog-inset) h-130 flex
          flex-col overflow-hidden sm:max-w-2xl
        '
      >
        <DialogHeader
          class='
            pr-8 gap-2 [@media(min-height:600px)]:gap-1.5 space-y-0 [@media(min-height:600px)]:flex-col
            min-w-0 flex-row items-baseline [@media(min-height:600px)]:items-stretch
          '
        >
          <DialogTitle
            class='
              line-clamp-1 [@media(min-height:600px)]:line-clamp-2 wrap-break-word
            '
          >
            {t('content.target.title', { name: props.item.name })}
          </DialogTitle>
          <Show when={props.version?.versionNumber}>
            {(versionNumber) => (
              <DialogDescription class='truncate'>
                {t('content.target.version', { number: versionNumber() })}
              </DialogDescription>
            )}
          </Show>
        </DialogHeader>
        <InstallTargetTabs
          item={props.item}
          version={props.version}
          filters={props.filters}
          manager={props.manager}
          onCloseDialog={() => others.onOpenChange?.(false)}
        />
      </DialogContent>
    </Dialog>
  );
};
