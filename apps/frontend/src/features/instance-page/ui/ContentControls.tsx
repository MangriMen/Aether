import type { ComponentProps } from '@solidjs/web';

import { createMemo, splitProps, type Component } from 'solid-js';

import type { Instance } from '@/features/instance';

import { useTranslation } from '@/shared/i18n';
import { CombinedTextField } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { InstallContentButtonProps } from './InstallContentButton';

import { InstallContentButton } from './InstallContentButton';

export type ContentControlsProps = ComponentProps<'div'> &
  Pick<InstallContentButtonProps, 'contentTypes'> & {
    instanceId: Instance['id'];
    contentsCount: number;
    isInstalling?: boolean;
    onSearch?: (query: string) => void;
    onInstallContentClick?: () => void;
  };

export const ContentControls: Component<ContentControlsProps> = (props) => {
  const [local, others] = splitProps(props, [
    'instanceId',
    'contentsCount',
    'isInstalling',
    'onSearch',
    'onInstallContentClick',
    'contentTypes',
    'class',
  ]);

  const [{ t }] = useTranslation();

  const searchPlaceholder = createMemo(() =>
    t('content.searchCount', { count: local.contentsCount }),
  );

  return (
    <div class={cn('gap-2 flex items-center', local.class)} {...others}>
      <CombinedTextField
        class='w-full'
        name='search'
        inputProps={{ type: 'text', placeholder: searchPlaceholder() }}
        onChange={local.onSearch}
      />
      <InstallContentButton
        instanceId={local.instanceId}
        onInstallContentClick={local.onInstallContentClick}
        contentTypes={local.contentTypes}
        disabled={local.isInstalling}
      />
    </div>
  );
};
