import type { Component } from 'solid-js';

import {
  ContentInstallButton,
  ContentMisfitNote,
  type ContentItem,
  type useContentItemActions,
} from '@/features/content';

import { ContentOpenInBrowserButton } from './ContentOpenInBrowserButton';

/** Installing the project and opening its page, in the header of the content page. */
export const ContentItemPageActions: Component<{
  item: ContentItem | undefined;
  isLoading: boolean;
  actions: ReturnType<typeof useContentItemActions>;
}> = (props) => (
  <div class='gap-1 flex flex-col items-end'>
    <div class='gap-2 flex'>
      <ContentInstallButton
        isInstalled={props.actions.isInstalled()}
        isInstalling={props.actions.isInstalling()}
        isLoading={props.isLoading || props.actions.isPrefetching()}
        misfit={props.actions.misfit()}
        disabled={props.actions.isInstalled() || !props.item}
        onClick={props.actions.requestInstall}
      />

      <ContentOpenInBrowserButton
        href={props.item?.url}
        loading={props.isLoading}
      />
    </div>
    <ContentMisfitNote misfit={props.actions.misfit()} />
  </div>
);
