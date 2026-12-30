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

import type { AskedVersion } from '../lib/useCheckedInstall';
import type { ContentFilters, ContentItem } from '../model/contentItem';
import type { ContentManager } from '../model/contentManager';

import { InstallTargetList } from './InstallTargetList';

export type InstallContentDialogProps = DialogRootProps & {
  item: ContentItem;
  /** Only this version is checked and installed; any version of the item without it. */
  version?: AskedVersion & { versionNumber?: string };
  /** Of the page: the version offered for an instance it does not fit goes by them. */
  filters?: ContentFilters;
  manager: ContentManager;
};

export const InstallContentDialog: Component<InstallContentDialogProps> = (
  props,
) => {
  const others = omit(props, 'item', 'version', 'filters', 'manager');

  const [{ t }] = useTranslation();

  return (
    <Dialog {...others}>
      {/* Of one height whatever is listed: nothing jumps under the pointer. */}
      <DialogContent class='gap-3 h-130 flex flex-col overflow-hidden sm:max-w-2xl'>
        <DialogHeader class='pr-8 min-w-0'>
          <DialogTitle class='line-clamp-2 leading-6 wrap-break-word'>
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
        <InstallTargetList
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
