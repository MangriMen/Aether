import type { Component } from 'solid-js';

import type { ContentItem } from '@/features/content';

import {
  ContentInstallButton,
  ContentMisfitNote,
  useContentItemActions,
} from '@/features/content';

import { ContentOpenInBrowserButton } from './ContentOpenInBrowserButton';

/** Installing the project and opening its page, in the header of the content page. */
export const ContentItemPageActions: Component<{
  item: ContentItem | undefined;
  isLoading: boolean;
}> = (props) => {
  const { isInstalled, isInstalling, isPrefetching, misfit, requestInstall } =
    useContentItemActions(() => props.item);

  return (
    <div class='gap-1 flex flex-col items-end'>
      <div class='gap-2 flex'>
        <ContentInstallButton
          isInstalled={isInstalled()}
          isInstalling={isInstalling()}
          isLoading={props.isLoading || isPrefetching()}
          misfit={misfit()}
          disabled={isInstalled() || !props.item}
          onClick={requestInstall}
        />

        <ContentOpenInBrowserButton
          href={props.item?.url}
          loading={props.isLoading}
        />
      </div>
      <ContentMisfitNote misfit={misfit()} />
    </div>
  );
};
