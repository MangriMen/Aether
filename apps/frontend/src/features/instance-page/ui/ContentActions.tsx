import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import IconMdiDelete from '~icons/mdi/delete';
import IconMdiMore from '~icons/mdi/dots-vertical';
import { omit, Show } from 'solid-js';

import {
  getContentFileTitle,
  isLocalContentFile,
  useDisableContents,
  useEnableContents,
  useRemoveContents,
  type ContentFile,
} from '@/features/content';
import { useRevealContentFile } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import {
  CombinedTooltip,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  IconButton,
  Switch,
  SwitchControl,
  SwitchThumb,
  useAfterMenuClosed,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useConfirmRemoveContents } from '../lib/useConfirmRemoveContents';
import { useUnlinkSource } from '../lib/useUnlinkSource';

export type ContentActionsProps = ComponentProps<'div'> & {
  instanceId: string;
  content: ContentFile;
};

export const ContentActions: Component<ContentActionsProps> = (props) => {
  const others = omit(props, 'instanceId', 'content', 'class');

  const [{ t }] = useTranslation();

  const { mutate: disableContents } = useDisableContents();
  const { mutate: enableContents } = useEnableContents();

  const { mutate: removeInstanceContents } = useRemoveContents();
  const { mutate: revealContentFile } = useRevealContentFile();

  const handleToggleDisable = () => {
    if (props.content.disabled) {
      void enableContents({
        id: props.instanceId,
        paths: [props.content.contentPath],
      });
    } else {
      void disableContents({
        id: props.instanceId,
        paths: [props.content.contentPath],
      });
    }
  };

  const confirmRemove = useConfirmRemoveContents();

  const handleRemove = async () => {
    // As asked about: the row may show another file by the time of the answer.
    const id = props.instanceId;
    const paths = [props.content.contentPath];

    const choice = await confirmRemove(id, [props.content]);

    if (choice) {
      void removeInstanceContents({ id, paths, ...choice });
    }
  };

  const unlinkSource = useUnlinkSource();
  // The question must open after the menu: it gives the focus to its button as it goes.
  const chosen = useAfterMenuClosed();

  const handleUnlinkSource = () => {
    const id = props.instanceId;
    const content = props.content;

    chosen.defer(() => void unlinkSource(id, content));
  };

  const handleShowFile = () => {
    void revealContentFile({
      id: props.instanceId,
      contentPath: props.content.contentPath,
    });
  };

  return (
    <div class={cn('gap-2 flex items-center', props.class)} {...others}>
      <Switch
        checked={!props.content.disabled}
        onChange={handleToggleDisable}
        aria-label={
          getContentFileTitle(props.content) ?? props.content.contentPath
        }
      >
        <SwitchControl>
          <SwitchThumb />
        </SwitchControl>
      </Switch>
      <CombinedTooltip
        label={t('common.remove')}
        as={IconButton}
        variant='ghost'
        class='
          p-0
          enabled:hover:bg-destructive/solid-hover
          enabled:active:bg-destructive/solid-active
        '
        icon={IconMdiDelete}
        data-destructive=''
        onClick={() => void handleRemove()}
      />
      <DropdownMenu>
        <DropdownMenuTrigger
          as={IconButton}
          variant='ghost'
          class='p-0'
          icon={IconMdiMore}
          aria-label={t('common.moreActions')}
        />
        <DropdownMenuContent onCloseAutoFocus={chosen.onMenuClosed}>
          <DropdownMenuItem onSelect={handleShowFile}>
            {t('instance.showFile')}
          </DropdownMenuItem>
          <Show when={!isLocalContentFile(props.content)}>
            <DropdownMenuItem onSelect={handleUnlinkSource}>
              {t('instance.unlinkSource.action')}
            </DropdownMenuItem>
          </Show>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
};
