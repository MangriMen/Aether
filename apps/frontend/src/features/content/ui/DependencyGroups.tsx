import { For, Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { cn } from '@/shared/utils';

import type { ProviderId } from '../model/contentItem';
import type { ContentHrefParams } from '../model/contentSearchParams';
import type { InstallPreview } from '../model/installPreview';

import { useEnabledDependencies } from '../lib/useEnabledDependencies';
import { DependencyList } from './DependencyList';
import { EnableDependencyButton } from './EnableDependencyButton';

export type DependencyGroupsProps = {
  preview: InstallPreview;
  /** The instance the preview is about. */
  instanceId: string;
  providerId: ProviderId;
  linkParams?: ContentHrefParams;
  class?: string;
};

/** What comes along with an install, what is there already and what is amiss. */
export const DependencyGroups: Component<DependencyGroupsProps> = (props) => {
  const [{ t }] = useTranslation();
  const { groups, markAsEnabled, rootRef } = useEnabledDependencies(
    () => props.preview,
    () => props.instanceId,
  );

  return (
    <div
      ref={rootRef}
      // Takes the focus when the last button in it goes.
      tabindex={-1}
      class={cn(
        `
          flex min-w-0 shrink-0 flex-col rounded-sm px-1
          focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:outline-none
        `,
        props.class,
      )}
    >
      <For each={groups()} keyed={(group) => group.status}>
        {(group) => (
          <DependencyList
            title={t(`content.dependencies.status.${group().status}`)}
            items={group().dependencies}
            providerId={props.providerId}
            linkParams={props.linkParams}
            action={(item, name) => (
              <Show when={item.status === 'disabled' && item.contentPath}>
                {(contentPath) => (
                  <EnableDependencyButton
                    instanceId={props.instanceId}
                    contentPath={contentPath()}
                    name={name() ?? ''}
                    onEnabled={() => markAsEnabled(contentPath())}
                  />
                )}
              </Show>
            )}
          />
        )}
      </For>
    </div>
  );
};
