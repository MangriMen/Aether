import IconMdiMagnify from '~icons/mdi/magnify';
import { createSignal, Match, Show, Switch, type Component } from 'solid-js';

import type { Instance } from '@/features/instance';

import { useTranslation } from '@/shared/i18n';
import {
  CombinedTextField,
  EmptyState,
  LoadError,
  SkeletonList,
} from '@/shared/ui-kit';
import { cn, createDelayedFlag } from '@/shared/utils';

import {
  useInstallTargets,
  type InstallTargetsOptions,
} from '../lib/useInstallTargets';
import { DIALOG_BLEED_CLASS } from '../model/dialogBleed';
import { InstallContentDialogListItem } from './InstallContentDialogListItem';
import { InstallTargetSection } from './InstallTargetSection';
import { KnownDependencies } from './KnownDependencies';

export type InstallTargetListProps = InstallTargetsOptions & {
  onCloseDialog: () => void;
};

/** The instances of the user to install into, found by name. */
export const InstallTargetList: Component<InstallTargetListProps> = (props) => {
  const [{ t }] = useTranslation();
  const [query, setQuery] = createSignal('');

  const targets = useInstallTargets(props, query);
  const showSkeleton = createDelayedFlag(targets.isLoading);

  const row = (instance: Instance, isUnfit?: boolean) => (
    <InstallContentDialogListItem
      contentId={props.item.id}
      instance={instance}
      manager={props.manager}
      reason={isUnfit ? targets.reason(instance) : undefined}
      isAsking={targets.isAsking(instance)}
      onInstall={() => targets.install(instance)}
      onCloseDialog={props.onCloseDialog}
    />
  );

  return (
    <div class='gap-3 flex min-h-0 flex-1 flex-col'>
      <Show when={targets.instances.data()?.length}>
        <CombinedTextField
          value={query()}
          onChange={setQuery}
          inputProps={{
            class: 'pl-10',
            placeholder: t('instance.searchInstance'),
            'aria-label': t('instance.searchInstance'),
            type: 'text',
          }}
          leadingIcons={
            <div class='px-2.5 my-px flex h-full items-center'>
              <IconMdiMagnify />
            </div>
          }
        />
      </Show>
      {/* The padding of the scroll keeps a focused row from under a section heading. */}
      <div
        class={cn(
          'flex min-h-0 flex-1 scroll-pt-8 flex-col overflow-y-auto',
          DIALOG_BLEED_CLASS,
        )}
      >
        <Switch>
          <Match when={targets.isLoading()}>
            <Show when={showSkeleton()}>
              <SkeletonList itemsCount={4} height={52} radius={6} />
            </Show>
          </Match>
          <Match when={targets.instances.isFailed()}>
            <LoadError variant='inline' onRetry={targets.instances.refetch} />
          </Match>
          <Match when={targets.instances.data()?.length === 0}>
            <EmptyState title={t('content.target.noInstances')} />
          </Match>
          <Match when={targets.found().length === 0}>
            <EmptyState title={t('content.noMatchingInstances')} />
          </Match>
          <Match when={targets.sections()}>
            {(sections) => (
              <>
                <InstallTargetSection
                  title={t('content.target.fitting', {
                    number: sections().fitting.length,
                  })}
                  instances={sections().fitting}
                >
                  {(instance) => row(instance)}
                </InstallTargetSection>
                <Show when={sections().unfitting.length > 0}>
                  <InstallTargetSection
                    title={t('content.target.unfitting', {
                      number: sections().unfitting.length,
                    })}
                    instances={sections().unfitting}
                  >
                    {(instance) => row(instance, true)}
                  </InstallTargetSection>
                </Show>
              </>
            )}
          </Match>
          <Match when>
            <InstallTargetSection instances={targets.found()}>
              {(instance) => row(instance)}
            </InstallTargetSection>
          </Match>
        </Switch>
      </div>
      <p
        class='
          text-sm/4 text-muted-foreground line-clamp-2 shrink-0 wrap-break-word
          empty:hidden
        '
      >
        <KnownDependencies
          item={props.item}
          version={props.version}
          providerId={props.manager.providerId()}
        />
      </p>
    </div>
  );
};
