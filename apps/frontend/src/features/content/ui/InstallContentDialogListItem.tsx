import type { Component } from 'solid-js';

import {
  getInstanceIconProps,
  InstanceIcon,
  INSTANCE_ROUTES,
  type Instance,
} from '@/features/instance';
import { useTranslation } from '@/shared/i18n';

import type { ContentManager } from '../model/contentManager';

import { loaderSetup } from '../model/loaderSetup';
import { ContentInstallButton } from './ContentInstallButton';

export interface InstallContentDialogListItemProps {
  contentId: string;
  instance: Instance;
  manager: ContentManager;
  /** Why the content does not fit the instance; `undefined` where nothing says so. */
  reason?: string;
  /** What comes along is being asked, before the install. */
  isAsking?: boolean;
  onInstall: () => void;
  onCloseDialog?: () => void;
}

export const InstallContentDialogListItem: Component<
  InstallContentDialogListItemProps
> = (props) => {
  const [{ t }] = useTranslation();

  const isInstalled = () =>
    props.manager.isInstalled(props.contentId, props.instance.id);

  const isInstalling = () =>
    props.manager.isInstalling(props.contentId, props.instance.id);

  const details = () =>
    [
      loaderSetup(props.instance),
      props.reason,
      props.manager.hasOtherVersion?.(props.contentId, props.instance.id)
        ? t('content.target.otherVersion')
        : undefined,
    ]
      .filter(Boolean)
      .join(' · ');

  // Nothing is left to warn about once it is there, or on its way.
  const misfit = () =>
    isInstalled() || isInstalling() ? undefined : props.reason;

  return (
    <li class='gap-3 py-2 flex items-center'>
      <InstanceIcon
        class='size-9'
        {...getInstanceIconProps(props.instance)}
        alt=''
      />
      <div class='min-w-0 flex-1'>
        <a
          href={INSTANCE_ROUTES.INSTANCE(props.instance.id)}
          onClick={() => props.onCloseDialog?.()}
          class='
            px-1 -mx-1 font-medium line-clamp-2 rounded-sm wrap-break-word
            hover:underline
            focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:outline-none
          '
        >
          {props.instance.name}
        </a>
        <p class='text-sm text-muted-foreground truncate'>{details()}</p>
      </div>
      <ContentInstallButton
        size='sm'
        isInstalled={isInstalled()}
        isInstalling={isInstalling()}
        isLoading={props.isAsking}
        misfit={misfit()}
        aria-haspopup={misfit() ? 'dialog' : undefined}
        onClick={() => props.onInstall()}
      />
    </li>
  );
};
