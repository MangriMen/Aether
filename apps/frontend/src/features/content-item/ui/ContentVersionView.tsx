import type { ComponentProps } from '@solidjs/web';

import { Dynamic } from '@solidjs/web';
import IconMdiAlert from '~icons/mdi/alert';
import IconMdiChevronRight from '~icons/mdi/chevron-right';
import IconMdiOpenInNew from '~icons/mdi/open-in-new';
import { Match, Show, Switch, type Component, omit } from 'solid-js';

import type { ContentItem } from '@/features/content';

import {
  ContentMisfitNote,
  ContentVersionTypeBadge,
  createContentVersionsHref,
  useContentContext,
  useContentHrefParams,
  useContentVersion,
} from '@/features/content';
import { isUnsupportedOperationError } from '@/features/errors';
import { useTranslation } from '@/shared/i18n';
import { MarkdownRenderer } from '@/shared/markdown';
import {
  Button,
  CombinedTooltip,
  IconButton,
  LoadError,
  Skeleton,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useContentVersionInstall } from '../lib/useContentVersionInstall';
import { ContentVersionDetails } from './ContentVersionDetails';

export type ContentVersionViewProps = ComponentProps<'div'> & {
  versionId: string;
  item: ContentItem | undefined;
};

/** One version of a content item, shown inside its page under the Versions tab. */
export const ContentVersionView: Component<ContentVersionViewProps> = (
  props,
) => {
  const others = omit(props, 'class', 'versionId', 'item');

  const [{ t }] = useTranslation();
  const [context] = useContentContext();
  const version = useContentVersion(() =>
    context.providerId
      ? { versionId: props.versionId, providerId: context.providerId }
      : undefined,
  );
  const versionData = version.data;
  // A failed background refresh keeps the version that is already shown.
  const loadError = () => (version.isFailed() ? version.error() : null);

  const {
    install,
    icon,
    installLabel,
    isCurrentVersionInstalled,
    isInstalling,
    misfit,
  } = useContentVersionInstall(versionData, () => props.item);

  const hrefParams = useContentHrefParams();
  const versionsHref = () =>
    createContentVersionsHref(props.item?.id ?? '', hrefParams());

  return (
    <div
      class={cn('max-w-6xl gap-4 @container flex flex-col', props.class)}
      {...others}
    >
      <nav class='gap-1 text-muted-foreground flex items-center'>
        <a href={versionsHref()} class='hover:text-foreground hover:underline'>
          {t('content.item.versions')}
        </a>
        <IconMdiChevronRight />
        <Show
          when={versionData()}
          fallback={
            <Show when={!loadError()}>
              <Skeleton width={96} height={16} />
            </Show>
          }
        >
          {(data) => (
            <span class='min-w-0 truncate text-foreground'>
              {data().versionNumber}
            </span>
          )}
        </Show>
      </nav>

      <Switch>
        <Match when={isUnsupportedOperationError(loadError())}>
          <p class='text-muted-foreground'>{t('contentVersion.unsupported')}</p>
        </Match>
        <Match when={loadError()}>
          <LoadError
            class='py-8'
            message={t('contentVersion.loadFailed')}
            onRetry={version.refetch}
          />
        </Match>
        <Match when={versionData()}>
          {(data) => (
            <>
              <div class='gap-3 flex flex-wrap items-center justify-between'>
                <div class='gap-1 flex min-w-0 flex-col wrap-anywhere'>
                  <div class='gap-2 flex flex-wrap items-center'>
                    <h2 class='text-xl font-semibold text-foreground'>
                      {data().name || data().versionNumber}
                    </h2>
                    <ContentVersionTypeBadge
                      type={data().versionType}
                      label={t(`contentVersion.channels.${data().versionType}`)}
                    />
                  </div>
                  <span class='text-muted-foreground'>
                    {data().versionNumber}
                  </span>
                </div>

                <div class='gap-1 ml-auto flex flex-col items-end'>
                  <div class='gap-2 flex'>
                    <Button
                      class='max-w-80'
                      variant={misfit() ? 'warning' : 'default'}
                      onClick={install}
                      loading={isInstalling()}
                      disabled={isCurrentVersionInstalled() || !props.item}
                    >
                      <Dynamic
                        class='shrink-0'
                        component={misfit() ? IconMdiAlert : icon()}
                      />
                      <span class='truncate'>
                        {installLabel(data().versionNumber)}
                      </span>
                    </Button>
                    <Show when={data().webUrl}>
                      {(href) => (
                        <CombinedTooltip
                          label={t('content.openInBrowser')}
                          as='div'
                          class='size-min'
                        >
                          <IconButton
                            variant='secondary'
                            as='a'
                            href={href()}
                            target='_blank'
                            rel='noreferrer'
                            icon={IconMdiOpenInNew}
                          />
                        </CombinedTooltip>
                      )}
                    </Show>
                  </div>
                  <ContentMisfitNote misfit={misfit()} />
                </div>
              </div>

              <div class='gap-4 @3xl:grid-cols-[minmax(0,1fr)_16rem] grid grid-cols-1 items-start'>
                <section class='min-w-0 rounded-md border bg-surface'>
                  <h2 class='px-4 pt-4 text-base font-semibold'>
                    {t('contentVersion.changelog')}
                  </h2>
                  <Show
                    when={data().changelog?.trim()}
                    fallback={
                      <p class='p-4 text-muted-foreground'>
                        {t('contentVersion.noChangelog')}
                      </p>
                    }
                  >
                    {(changelog) => (
                      <MarkdownRenderer class='p-4' children={changelog()} />
                    )}
                  </Show>
                </section>

                <ContentVersionDetails version={data()} />
              </div>
            </>
          )}
        </Match>
        <Match when>
          <Skeleton height={96} />
        </Match>
      </Switch>
    </div>
  );
};
