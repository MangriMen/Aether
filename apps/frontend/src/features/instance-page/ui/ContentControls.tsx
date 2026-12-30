import type { ComponentProps } from '@solidjs/web';

import { createMemo, type Component, omit } from 'solid-js';

import type { Instance } from '@/features/instance';

import { useTranslation } from '@/shared/i18n';
import { CombinedTextField } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { InstallContentButtonProps } from './InstallContentButton';

import { InstallContentButton } from './InstallContentButton';

export type ContentControlsProps = ComponentProps<'div'> &
  Pick<InstallContentButtonProps, 'contentTypes' | 'blockedReason'> & {
    instanceId: Instance['id'];
    contentsCount: number;
    search?: string;
    onSearch?: (query: string) => void;
    onInstallContentClick?: () => void;
  };

export const ContentControls: Component<ContentControlsProps> = (props) => {
  const others = omit(
    props,
    'instanceId',
    'contentsCount',
    'blockedReason',
    'search',
    'onSearch',
    'onInstallContentClick',
    'contentTypes',
    'class',
  );

  const [{ t }] = useTranslation();

  const searchPlaceholder = createMemo(() =>
    t('content.searchCount', { count: props.contentsCount }),
  );

  return (
    <div class={cn('gap-2 flex items-center', props.class)} {...others}>
      <CombinedTextField
        class='w-full'
        name='search'
        inputProps={{ type: 'text', placeholder: searchPlaceholder() }}
        value={props.search ?? ''}
        onChange={props.onSearch}
      />
      <InstallContentButton
        instanceId={props.instanceId}
        onInstallContentClick={props.onInstallContentClick}
        contentTypes={props.contentTypes}
        blockedReason={props.blockedReason}
      />
    </div>
  );
};
