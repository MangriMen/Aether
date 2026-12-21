import IconMdiMore from '~icons/mdi/dots-vertical';
import IconMdiDownload from '~icons/mdi/download';
import IconMdiFileFindOutline from '~icons/mdi/file-find-outline';
import IconMdiMagnify from '~icons/mdi/magnify';
import { Show, type Component, omit } from 'solid-js';

import type { KobalteDomProps } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  IconButton,
} from '@/shared/ui-kit';

export type JavaVersionActionsProps = KobalteDomProps<'div'> & {
  majorVersion: number;
  isInstalling?: boolean;
  onInstallRecommended?: () => void;
  onDetect?: () => void;
  onBrowse?: () => void;
};

export const JavaVersionActions: Component<JavaVersionActionsProps> = (
  props,
) => {
  const others = omit(
    props,
    'majorVersion',
    'isInstalling',
    'onInstallRecommended',
    'onDetect',
    'onBrowse',
  );

  const [{ t }] = useTranslation();

  return (
    <DropdownMenu {...others}>
      <DropdownMenuTrigger
        as={IconButton}
        variant='ghost'
        class='p-0'
        icon={IconMdiMore}
        aria-label={t('javaVersion.actionsLabel', {
          majorVersion: props.majorVersion,
        })}
      />
      <DropdownMenuContent>
        <Show when={props.onDetect}>
          <DropdownMenuItem
            as={Button}
            class='w-full justify-start'
            variant='ghost'
            leadingIcon={IconMdiMagnify}
            onSelect={props.onDetect}
            disabled={props.isInstalling}
          >
            {t('javaVersion.detect')}
          </DropdownMenuItem>
        </Show>

        <Show when={props.onBrowse}>
          <DropdownMenuItem
            as={Button}
            class='w-full justify-start'
            variant='ghost'
            leadingIcon={IconMdiFileFindOutline}
            onSelect={props.onBrowse}
            disabled={props.isInstalling}
          >
            {t('javaVersion.browse')}
          </DropdownMenuItem>
        </Show>

        <DropdownMenuItem
          as={Button}
          class='w-full justify-start'
          variant='ghost'
          leadingIcon={IconMdiDownload}
          onSelect={props.onInstallRecommended}
          disabled={props.isInstalling}
          loading={props.isInstalling}
        >
          {t('javaVersion.installRecommended')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
