import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { open } from '@tauri-apps/plugin-dialog';
import IconMdiChevronDown from '~icons/mdi/chevron-down';
import IconMdiPlus from '~icons/mdi/plus';
import { For, createMemo, omit } from 'solid-js';

import type { AtomicContentType } from '@/features/content';
import type { Instance } from '@/features/instance';

import {
  ATOMIC_CONTENT_TYPES,
  CONTENT_TYPE_TO_TITLE,
  useImportContents,
} from '@/features/content';
import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  IconButton,
  Separator,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { OPEN_FILTERS_BY_CONTENT_TYPE } from '../model/constants';

export type InstallContentButtonProps = ComponentProps<'div'> & {
  instanceId: Instance['id'];
  onInstallContentClick?: () => void;
  contentTypes?: readonly AtomicContentType[];
  disabled?: boolean;
};

export const InstallContentButton: Component<InstallContentButtonProps> = (
  props,
) => {
  const others = omit(
    props,
    'instanceId',
    'onInstallContentClick',
    'contentTypes',
    'disabled',
    'class',
  );

  const [{ t }] = useTranslation();

  const contentTypes = createMemo(
    () => props.contentTypes || ATOMIC_CONTENT_TYPES,
  );

  const { mutate: importContents } = useImportContents();

  const handleAddContents = async (contentType: AtomicContentType) => {
    let paths: string[] | null;

    try {
      paths = await open({
        multiple: true,
        directory: false,
        filters: OPEN_FILTERS_BY_CONTENT_TYPE[contentType],
      });
    } catch (error) {
      logError('Failed to pick files to import:', error);
      return;
    }

    if (!paths) {
      return;
    }

    void importContents({ id: props.instanceId, paths, type: contentType });
  };

  return (
    <div class={cn('flex', props.class)} {...others}>
      {/* Blocked, it is not the main action: that is the install of the game then. */}
      <Button
        variant={props.disabled ? 'secondary' : 'default'}
        class='min-w-max rounded-r-none'
        leadingIcon={IconMdiPlus}
        onClick={props.onInstallContentClick}
        disabled={props.disabled}
      >
        {t('instance.installContent')}
      </Button>
      <Separator class='bg-primary/50 h-auto' orientation='vertical' />
      <DropdownMenu>
        <DropdownMenuTrigger
          as={IconButton}
          variant={props.disabled ? 'secondary' : 'default'}
          class='rounded-l-none'
          icon={IconMdiChevronDown}
          aria-label={t('common.add')}
          disabled={props.disabled}
        />
        <DropdownMenuContent>
          <For each={contentTypes()}>
            {(contentType) => (
              <DropdownMenuItem onSelect={() => handleAddContents(contentType)}>
                <span>
                  {t('common.add')}
                  &nbsp;
                  <span class='lowercase'>
                    {t(`content.${CONTENT_TYPE_TO_TITLE[contentType]}`)}
                  </span>
                </span>
              </DropdownMenuItem>
            )}
          </For>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
};
