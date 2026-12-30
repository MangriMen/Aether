import { Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';

import type { AskedVersion } from '../model/contentFit';
import type { ContentItem, ProviderId } from '../model/contentItem';

import { useContentVersions } from '../api/contentQueries';
import {
  describedVersion,
  previewsDependencies,
  requiredDependencies,
} from '../model/installPreview';
import { DependencyList } from './DependencyList';

export type KnownDependenciesProps = {
  item: ContentItem;
  /** The version asked for; without it what the newest release needs is told. */
  version?: AskedVersion;
  providerId: ProviderId | undefined;
};

/**
 * What the content is known to need, where the instance is not chosen yet: a word about it, not a
 * promise of what gets installed.
 */
export const KnownDependencies: Component<KnownDependenciesProps> = (props) => {
  const [{ t }] = useTranslation();

  const versions = useContentVersions(() =>
    props.providerId && previewsDependencies(props.item.contentType)
      ? { contentId: props.item.id, providerId: { ...props.providerId } }
      : undefined,
  );

  const needed = () => {
    const version = describedVersion(
      versions.data() ?? [],
      props.item.contentType,
      props.version?.id,
    );

    return version ? requiredDependencies(version) : [];
  };

  return (
    <Show when={needed().length > 0}>
      <div class='text-sm min-w-0 shrink-0'>
        <DependencyList
          title={t(
            props.version
              ? 'content.dependencies.needs'
              : 'content.dependencies.usuallyNeeds',
          )}
          items={needed()}
          providerId={props.providerId!}
        />
      </div>
    </Show>
  );
};
