import { For, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';

import type { useContentHrefParams } from '../lib/useContentHrefParams';
import type { ProviderId } from '../model/contentItem';

import {
  groupDependencies,
  type InstallPreview,
} from '../model/installPreview';
import { DependencyList } from './DependencyList';

export type DependencyGroupsProps = {
  preview: InstallPreview;
  providerId: ProviderId;
  linkParams?: ReturnType<ReturnType<typeof useContentHrefParams>>;
};

/** What comes along with an install, what is there already and what is amiss. */
export const DependencyGroups: Component<DependencyGroupsProps> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <For each={groupDependencies(props.preview.dependencies)}>
      {(group) => (
        <DependencyList
          title={t(`content.dependencies.status.${group.status}`)}
          items={group.dependencies}
          providerId={props.providerId}
          linkParams={props.linkParams}
        />
      )}
    </For>
  );
};
