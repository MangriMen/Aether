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
  CombinedTooltip,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  IconButton,
  Separator,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { OPEN_EXTENSIONS_BY_CONTENT_TYPE } from '../model/constants';

export type InstallContentButtonProps = ComponentProps<'div'> & {
  instanceId: Instance['id'];
  onInstallContentClick?: () => void;
  contentTypes?: readonly AtomicContentType[];
  /** Why content cannot be added now; the button is blocked and says so. */
  blockedReason?: string;
};

export const InstallContentButton: Component<InstallContentButtonProps> = (
  props,
) => {
  const others = omit(
    props,
    'instanceId',
    'onInstallContentClick',
    'contentTypes',
    'blockedReason',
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
        filters: [
          {
            name: t(`content.${CONTENT_TYPE_TO_TITLE[contentType]}`) ?? '',
            extensions: OPEN_EXTENSIONS_BY_CONTENT_TYPE[contentType],
          },
          { name: t('common.allFiles') ?? '', extensions: ['*'] },
        ],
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
      {/* `aria-disabled`, not `disabled`: the keyboard reaches it and hears why. */}
      <CombinedTooltip
        as={Button}
        label={props.blockedReason}
        disableTooltip={!props.blockedReason}
        variant={props.blockedReason ? 'secondary' : 'default'}
        class='
          min-w-max rounded-r-none
          aria-disabled:cursor-not-allowed aria-disabled:opacity-50
        '
        leadingIcon={IconMdiPlus}
        aria-disabled={props.blockedReason ? 'true' : undefined}
        onClick={() => {
          if (!props.blockedReason) {
            props.onInstallContentClick?.();
          }
        }}
      >
        {t('instance.installContent')}
      </CombinedTooltip>
      <Separator class='bg-primary/50 h-auto' orientation='vertical' />
      <DropdownMenu>
        <DropdownMenuTrigger
          as={IconButton}
          variant={props.blockedReason ? 'secondary' : 'default'}
          class='rounded-l-none'
          icon={IconMdiChevronDown}
          aria-label={t('common.add')}
          disabled={Boolean(props.blockedReason)}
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
