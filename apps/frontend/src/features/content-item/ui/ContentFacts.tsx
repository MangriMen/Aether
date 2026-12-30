import type { ComponentProps } from '@solidjs/web';

import { For, omit, Show, type Component } from 'solid-js';

import { summarizeGameVersions, useCategoryLabel } from '@/features/content';
import { formatCompactNumber, formatRelativeTime } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';
import { cn } from '@/shared/utils';

import type { ContentFactsData } from '../model/contentFacts';

import { ContentDonationsField } from './ContentDonationsField';
import { ContentExternalLink } from './ContentExternalLink';
import { ContentField } from './ContentField';
import { ContentVersionBadgeList } from './ContentVersionBadgeList';

export type ContentFactsProps = ComponentProps<'aside'> & {
  facts: ContentFactsData;
};

/** The side of a content page: what the provider says about the project. */
export const ContentFacts: Component<ContentFactsProps> = (props) => {
  const others = omit(props, 'facts', 'class');

  const [{ t, locale }] = useTranslation();
  const categoryLabel = useCategoryLabel();

  const sides = () => props.facts.sides;

  return (
    <aside
      class={cn('rounded-md border bg-surface p-4', props.class)}
      aria-label={t('content.item.facts.title')}
      {...others}
    >
      {/* Two columns while it lies under the description. */}
      <dl class='gap-3 @3xl:grid-cols-1 grid grid-cols-2'>
        {/* As a string, so that a count of zero is shown too. */}
        <Show when={props.facts.downloads?.toString()}>
          {(downloads) => (
            <ContentField label={t('content.item.facts.downloads')}>
              {formatCompactNumber(Number(downloads()), locale())}
            </ContentField>
          )}
        </Show>
        <Show when={props.facts.updated}>
          {(date) => (
            <ContentField label={t('content.item.facts.updated')}>
              {formatRelativeTime(date(), locale())}
            </ContentField>
          )}
        </Show>
        <Show when={props.facts.loaders.length > 0}>
          <ContentField label={t('content.item.facts.loaders')}>
            <ContentVersionBadgeList
              items={
                props.facts.alsoDatapack
                  ? [...props.facts.loaders, t('content.datapack') ?? '']
                  : props.facts.loaders
              }
            />
          </ContentField>
        </Show>
        <Show when={summarizeGameVersions(props.facts.gameVersions)}>
          {(versions) => (
            <ContentField label={t('content.item.facts.gameVersions')}>
              {versions()}
            </ContentField>
          )}
        </Show>
        <Show when={props.facts.categories.length > 0}>
          <ContentField label={t('content.item.facts.categories')}>
            <ContentVersionBadgeList
              items={props.facts.categories.map(categoryLabel)}
            />
          </ContentField>
        </Show>
        <Show when={sides().client || sides().server}>
          <ContentField label={t('content.item.facts.environment')}>
            <Show when={sides().client}>
              {(side) => <div>{t(`content.item.facts.client.${side()}`)}</div>}
            </Show>
            <Show when={sides().server}>
              {(side) => <div>{t(`content.item.facts.server.${side()}`)}</div>}
            </Show>
          </ContentField>
        </Show>
        <Show when={props.facts.license}>
          {(license) => (
            <ContentField label={t('content.item.facts.license')}>
              <Show when={license().url} fallback={license().name}>
                {(url) => (
                  <ContentExternalLink href={url()} label={license().name} />
                )}
              </Show>
            </ContentField>
          )}
        </Show>
        <Show when={props.facts.links.length > 0}>
          <ContentField label={t('content.item.facts.links')}>
            <ul class='gap-1 flex flex-col items-start'>
              <For each={props.facts.links}>
                {(link) => (
                  <li>
                    <ContentExternalLink
                      href={link.url}
                      label={t(`content.item.facts.link.${link.kind}`)}
                    />
                  </li>
                )}
              </For>
            </ul>
          </ContentField>
        </Show>
        <Show when={props.facts.donations.length > 0}>
          <ContentDonationsField donations={props.facts.donations} />
        </Show>
      </dl>
    </aside>
  );
};
