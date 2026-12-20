import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createMemo, Show, omit } from 'solid-js';

import {
  InstanceIcon,
  type Instance,
  INSTANCE_ROUTES,
} from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { ContentCompatibilityResult } from '../model/compatibility';
import type { ContentManager } from '../model/contentManager';

import { type ContentItem } from '../model/contentItem';
import { ContentInstallButton } from './ContentInstallButton';

export interface InstallContentDialogListItemProps {
  item: ContentItem;
  instance: Instance;
  manager: ContentManager;
  checkCompatibilityData:
    | Record<Instance['id'], ContentCompatibilityResult>
    | undefined;
  isLoadingCheckCompatibilityData?: boolean;
  onCloseDialog?: () => void;
}

export const InstallContentDialogListItem: Component<
  ComponentProps<'div'> & InstallContentDialogListItemProps
> = (props) => {
  const others = omit(
    props,
    'manager',
    'item',
    'instance',
    'checkCompatibilityData',
    'isLoadingCheckCompatibilityData',
    'onCloseDialog',
    'class',
  );

  const [{ t }] = useTranslation();

  const isInstalledMemo = createMemo(() =>
    props.manager.createIsInstalled(
      () => props.item.id,
      () => props.instance.id,
    ),
  );
  const isInstalled = () => isInstalledMemo()();

  const isInstallingMemo = createMemo(() =>
    props.manager.createIsInstalling(
      () => props.item.id,
      () => props.instance.id,
    ),
  );
  const isInstalling = () => isInstallingMemo()();

  const isCompatible = () =>
    props.checkCompatibilityData?.[props.instance.id]?.isCompatible;

  const isFulfilledCompatible = () =>
    props.isLoadingCheckCompatibilityData || isCompatible();

  const handleInstall = () =>
    props.manager.installContent(props.item, props.instance.id);

  return (
    <CombinedTooltip
      as='div'
      label={t('instance.notCompatibleWithContent')}
      disableTooltip={isFulfilledCompatible()}
      class={cn('rounded-sm py-1.5 flex items-center justify-between', {
        'text-muted-foreground': !isFulfilledCompatible(),
      })}
      {...others}
    >
      <a
        href={INSTANCE_ROUTES.INSTANCE(props.instance.id)}
        onClick={() => props.onCloseDialog?.()}
      >
        <div
          class='
            gap-2 flex items-center
            hover:underline
          '
        >
          <InstanceIcon
            class='size-8'
            src={props.instance.iconPath ?? undefined}
          />
          {props.instance.name}
        </div>
      </a>

      <Show when={isFulfilledCompatible()}>
        <ContentInstallButton
          isInstalled={isInstalled()}
          isInstalling={isInstalling()}
          isLoading={props.isLoadingCheckCompatibilityData}
          onClick={handleInstall}
          size='sm'
        />
      </Show>
    </CombinedTooltip>
  );
};
