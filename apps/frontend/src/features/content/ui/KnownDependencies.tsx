import { For, Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';

import type { AskedVersion } from '../model/contentFit';
import type { ContentItem, ProviderId } from '../model/contentItem';

import { useContentVersions } from '../api/contentQueries';
import {
  describedVersion,
  previewsDependencies,
  requiredDependencies,
} from '../model/installPreview';
import { KnownDependencyName } from './KnownDependencyName';

/** A sentence holds a few names; the rest are counted. */
const NAMED_AT_ONCE = 3;

export type KnownDependenciesProps = {
  item: ContentItem;
  /** The version asked for; without it what the newest release needs is told. */
  version?: AskedVersion;
  providerId: ProviderId | undefined;
};

/**
 * What the content is known to need, where the instance is not chosen yet: a word about it, not a
 * promise of what gets installed. A sentence, so that it fits beside the buttons of a low window.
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

  const more = () => needed().length - NAMED_AT_ONCE;

  return (
    <Show when={needed().length > 0}>
      <span>
        {t(
          props.version
            ? 'content.dependencies.needs'
            : 'content.dependencies.usuallyNeeds',
        )}
        :{' '}
        <For each={needed().slice(0, NAMED_AT_ONCE)}>
          {(dependency, index) => (
            <>
              {index() > 0 ? ', ' : ''}
              <KnownDependencyName
                dependency={dependency}
                providerId={props.providerId!}
              />
            </>
          )}
        </For>
        {more() > 0
          ? `, ${t('content.dependencies.more', { count: more() })}`
          : ''}
      </span>
    </Show>
  );
};
