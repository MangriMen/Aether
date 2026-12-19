import type { ComponentProps } from '@solidjs/web';

import IconMdiMore from '~icons/mdi/dots-vertical';
import IconMdiDownload from '~icons/mdi/download';
import IconMdiFileFindOutline from '~icons/mdi/file-find-outline';
import IconMdiMagnify from '~icons/mdi/magnify';
import { Show, splitProps, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  IconButton,
} from '@/shared/ui-kit';

export type JavaVersionActionsProps = ComponentProps<'div'> & {
  majorVersion: number;
  isInstalling?: boolean;
  onInstallRecommended?: () => void;
  onDetect?: () => void;
  onBrowse?: () => void;
};

export const JavaVersionActions: Component<JavaVersionActionsProps> = (
  props,
) => {
  const [local, others] = splitProps(props, [
    'majorVersion',
    'isInstalling',
    'onInstallRecommended',
    'onDetect',
    'onBrowse',
  ]);

  const [{ t }] = useTranslation();

  return (
    <DropdownMenu {...others}>
      <DropdownMenuTrigger
        as={IconButton}
        variant='ghost'
        class='p-0'
        icon={IconMdiMore}
        aria-label={t('javaVersion.actionsLabel', {
          majorVersion: local.majorVersion,
        })}
      />
      <DropdownMenuContent>
        <Show when={local.onDetect}>
          <DropdownMenuItem
            as={Button}
            class='w-full justify-start'
            variant='ghost'
            leadingIcon={IconMdiMagnify}
            onSelect={local.onDetect}
            disabled={local.isInstalling}
          >
            {t('javaVersion.detect')}
          </DropdownMenuItem>
        </Show>

        <Show when={local.onBrowse}>
          <DropdownMenuItem
            as={Button}
            class='w-full justify-start'
            variant='ghost'
            leadingIcon={IconMdiFileFindOutline}
            onSelect={local.onBrowse}
            disabled={local.isInstalling}
          >
            {t('javaVersion.browse')}
          </DropdownMenuItem>
        </Show>

        <DropdownMenuItem
          as={Button}
          class='w-full justify-start'
          variant='ghost'
          leadingIcon={IconMdiDownload}
          onSelect={local.onInstallRecommended}
          disabled={local.isInstalling}
          loading={local.isInstalling}
        >
          {t('javaVersion.installRecommended')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
