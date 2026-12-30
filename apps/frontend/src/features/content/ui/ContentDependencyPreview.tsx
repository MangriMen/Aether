import { snapshot, type Component } from 'solid-js';

import { useInstance } from '@/features/instance';

import type { ContentItem, ContentVersion } from '../model/contentItem';

import { useContentHrefParams } from '../lib/useContentHrefParams';
import { useContentContext } from '../model/contentContext';
import { getPreviewPayload } from '../model/getPreviewPayload';
import { InstallPreviewSummary } from './InstallPreviewSummary';

export type ContentDependencyPreviewProps = {
  item: ContentItem | undefined;
  /** The version looked at; the provider picks one without it. */
  versionId?: ContentVersion['id'];
  /** Where there is nothing to install: it is there, on its way or does not fit. */
  isHidden: boolean;
  class?: string;
};

/** What installing from a page of content brings into the instance of that page. */
export const ContentDependencyPreview: Component<
  ContentDependencyPreviewProps
> = (props) => {
  const [context] = useContentContext();
  const hrefParams = useContentHrefParams();
  const instance = useInstance(() => context.instanceId);

  const payload = () => {
    if (props.isHidden) {
      return undefined;
    }

    return getPreviewPayload({
      item: props.item,
      contentVersion: props.versionId,
      providerId: context.providerId && snapshot(context.providerId),
      instanceId: context.instanceId,
      instance: instance.data(),
    });
  };

  return (
    <InstallPreviewSummary
      payload={payload()}
      providerId={context.providerId!}
      linkParams={hrefParams()}
      class={props.class}
    />
  );
};
