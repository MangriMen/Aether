import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import IconMdiDelete from '~icons/mdi/delete';
import IconMdiMore from '~icons/mdi/dots-vertical';
import { createSignal, omit, onFlush } from 'solid-js';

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
  const others = omit(props, 'instanceId', 'instancePath', 'content', 'class');

  const [{ t }] = useTranslation();

  const { mutate: disableContents } = useDisableContents();
  const { mutate: enableContents } = useEnableContents();

  const { mutate: removeInstanceContents } = useRemoveContents();
  const { mutate: revealInExplorer } = useRevealInExplorer();

  const handleToggleDisable = () => {
    if (props.content.disabled) {
      enableContents({
        id: props.instanceId,
        paths: [props.content.contentPath],
      }).catch(logError);
    } else {
      disableContents({
        id: props.instanceId,
        paths: [props.content.contentPath],
      }).catch(logError);
    }
  };

  const [confirmingRemove, setConfirmingRemove] = createSignal(false);

  const handleRemove = () => {
    // `mutate` holds writes queued before it: without onFlush the dialog stays until the removal ends.
    onFlush(() => setConfirmingRemove(false));
    removeInstanceContents({
      id: props.instanceId,
      paths: [props.content.contentPath],
    }).catch(logError);
  };

  const handleShowFile = () => {
    revealInExplorer({
      path: `${props.instancePath}/${props.content.contentPath}${props.content.disabled ? '.disabled' : ''}`,
      exact: false,
    }).catch(logError);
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
        onClick={() => setConfirmingRemove(true)}
      />
      <RemoveContentsDialog
        open={confirmingRemove()}
        onOpenChange={setConfirmingRemove}
        files={[props.content]}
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
            disabled={!props.instancePath}
          >
            {t('instance.showFile')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
};
