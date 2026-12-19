import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { open } from '@tauri-apps/plugin-dialog';
import IconMdiChevronDown from '~icons/mdi/chevron-down';
import IconMdiPlus from '~icons/mdi/plus';
import { splitProps, For, createMemo } from 'solid-js';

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
  contentTypes?: AtomicContentType[];
  disabled?: boolean;
};

export const InstallContentButton: Component<InstallContentButtonProps> = (
  props,
) => {
  const [local, others] = splitProps(props, [
    'instanceId',
    'onInstallContentClick',
    'disabled',
    'class',
  ]);

  const [{ t }] = useTranslation();

  const contentTypes = createMemo(
    () => props.contentTypes || ATOMIC_CONTENT_TYPES,
  );

  const { mutateAsync: importContents } = useImportContents();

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

    importContents({ id: local.instanceId, paths, type: contentType }).catch(
      logError,
    );
  };

  return (
    <div class={cn('flex', local.class)} {...others}>
      <Button
        class='min-w-max rounded-r-none'
        leadingIcon={IconMdiPlus}
        onClick={local.onInstallContentClick}
        disabled={local.disabled}
      >
        {t('instance.installContent')}
      </Button>
      <Separator class='bg-primary/50 h-auto' orientation='vertical' />
      <DropdownMenu>
        <DropdownMenuTrigger
          as={IconButton}
          class='rounded-l-none'
          icon={IconMdiChevronDown}
          aria-label={t('common.add')}
          disabled={local.disabled}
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
