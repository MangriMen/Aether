import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import IconMdiDelete from '~icons/mdi/delete';
import IconMdiMore from '~icons/mdi/dots-vertical';
import { createSignal, splitProps } from 'solid-js';

import {
  getContentFileTitle,
  useDisableContents,
  useEnableContents,
  useRemoveContents,
  type ContentFile,
} from '@/features/content';
import { useRevealInExplorer } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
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
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { RemoveContentsDialog } from './RemoveContentsDialog';

export type ContentActionsProps = ComponentProps<'div'> & {
  instanceId: string;
  instancePath?: string;
  content: ContentFile;
};

export const ContentActions: Component<ContentActionsProps> = (props) => {
  const [local, others] = splitProps(props, [
    'instanceId',
    'instancePath',
    'content',
    'class',
  ]);

  const [{ t }] = useTranslation();

  const { mutateAsync: disableContents } = useDisableContents();
  const { mutateAsync: enableContents } = useEnableContents();

  const { mutateAsync: removeInstanceContents } = useRemoveContents();
  const { mutateAsync: revealInExplorer } = useRevealInExplorer();

  const handleToggleDisable = () => {
    if (local.content.disabled) {
      enableContents({
        id: local.instanceId,
        paths: [local.content.contentPath],
      }).catch(logError);
    } else {
      disableContents({
        id: local.instanceId,
        paths: [local.content.contentPath],
      }).catch(logError);
    }
  };

  const [confirmingRemove, setConfirmingRemove] = createSignal(false);

  const handleRemove = () => {
    setConfirmingRemove(false);
    removeInstanceContents({
      id: local.instanceId,
      paths: [local.content.contentPath],
    }).catch(logError);
  };

  const handleShowFile = () => {
    revealInExplorer({
      path: `${local.instancePath}/${local.content.contentPath}${local.content.disabled ? '.disabled' : ''}`,
      exact: false,
    }).catch(logError);
  };

  return (
    <div class={cn('gap-2 flex items-center', local.class)} {...others}>
      <Switch
        checked={!local.content.disabled}
        onChange={handleToggleDisable}
        aria-label={
          getContentFileTitle(local.content) ?? local.content.contentPath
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
        onClick={() => setConfirmingRemove(true)}
      />
      <RemoveContentsDialog
        open={confirmingRemove()}
        onOpenChange={setConfirmingRemove}
        files={[local.content]}
        onConfirm={handleRemove}
      />
      <DropdownMenu>
        <DropdownMenuTrigger
          as={IconButton}
          variant='ghost'
          class='p-0'
          icon={IconMdiMore}
          aria-label={t('common.moreActions')}
        />
        <DropdownMenuContent>
          <DropdownMenuItem
            onSelect={handleShowFile}
            disabled={!local.instancePath}
          >
            {t('instance.showFile')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
};
