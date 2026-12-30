import type { ComponentProps } from '@solidjs/web';

import { For, Show, type Component, omit } from 'solid-js';

import type { ContentVersion } from '@/features/content';

import { MOD_LOADER_NAMES } from '@/features/minecraft';
import { formatBytes, formatCompactNumber, formatTime } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';
import { Badge } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { ContentField } from './ContentField';
import { ContentVersionBadgeList } from './ContentVersionBadgeList';
import { ContentVersionDependencyItem } from './ContentVersionDependencyItem';

export type ContentVersionDetailsProps = ComponentProps<'div'> & {
  version: ContentVersion;
};

const Section: Component<ComponentProps<'section'> & { title?: string }> = (
  props,
) => {
  const others = omit(props, 'title', 'children', 'class');

  return (
    <section
      class={cn(
        'gap-2 p-4 flex flex-col rounded-md border bg-surface',
        props.class,
      )}
      {...others}
    >
      <h2 class='text-base font-semibold'>{props.title}</h2>
      {props.children}
    </section>
  );
};

/** What the provider says of the version besides its changelog: for the side of the page. */
export const ContentVersionDetails: Component<ContentVersionDetailsProps> = (
  props,
) => {
  const others = omit(props, 'version', 'class');

  const [{ t, locale }] = useTranslation();

  return (
    <div class={cn('gap-4 flex flex-col', props.class)} {...others}>
      <Section title={t('contentVersion.details')}>
        <dl class='gap-3 flex flex-col'>
          <ContentField label={t('contentVersion.published')}>
            {formatTime(props.version.datePublished, locale())}
          </ContentField>

          <ContentField label={t('contentVersion.downloads')}>
            {formatCompactNumber(props.version.downloads, locale())}
          </ContentField>

          <Show when={props.version.gameVersions.length > 0}>
            <ContentField label={t('contentVersion.gameVersion')}>
              <ContentVersionBadgeList items={props.version.gameVersions} />
            </ContentField>
          </Show>

          <Show when={props.version.loaders.length > 0}>
            <ContentField label={t('contentVersion.loaders')}>
              <ContentVersionBadgeList
                items={props.version.loaders.map(
                  (loader) => MOD_LOADER_NAMES[loader],
                )}
              />
            </ContentField>
          </Show>
        </dl>
      </Section>

      <Show when={props.version.files.length > 0}>
        <Section title={t('contentVersion.files')}>
          <ul class='gap-2 flex flex-col'>
            <For each={props.version.files}>
              {(file) => (
                <li class='gap-1 flex flex-col'>
                  <span class='break-all'>{file.fileName}</span>
                  <span class='gap-2 text-muted-foreground flex items-center'>
                    {formatBytes(file.size, locale())}
                    <Show when={file.primary}>
                      <Badge variant='secondary'>
                        {t('contentVersion.primaryFile')}
                      </Badge>
                    </Show>
                  </span>
                </li>
              )}
            </For>
          </ul>
        </Section>
      </Show>

      <Show when={props.version.dependencies.length > 0}>
        <Section title={t('contentVersion.dependencies')}>
          <ul class='gap-2 flex flex-col'>
            <For each={props.version.dependencies}>
              {(dependency) => (
                <ContentVersionDependencyItem dependency={dependency} />
              )}
            </For>
          </ul>
        </Section>
      </Show>
    </div>
  );
};
