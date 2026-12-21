import type { ComponentProps, JSX } from '@solidjs/web';

import { For, Show, type Component, omit } from 'solid-js';

import type { ContentVersion } from '@/features/content';

import { dayjs, formatBytes, formatTime } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';
import { Badge } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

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
        'gap-2 p-4 flex flex-col rounded-md border bg-card/card',
        props.class,
      )}
      {...others}
    >
      <h2 class='text-base font-semibold'>{props.title}</h2>
      {props.children}
    </section>
  );
};

/** A label over its value, so that a long value has the whole width of the card. */
const Field: Component<{ label?: string; children: JSX.Element }> = (props) => (
  <div class='gap-1 flex flex-col'>
    <dt class='text-sm text-muted-foreground'>{props.label}</dt>
    <dd class='min-w-0'>{props.children}</dd>
  </div>
);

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
          <Field label={t('contentVersion.published')}>
            {formatTime(dayjs(props.version.datePublished))}
          </Field>

          <Show when={props.version.gameVersions.length > 0}>
            <Field label={t('contentVersion.gameVersion')}>
              <ContentVersionBadgeList items={props.version.gameVersions} />
            </Field>
          </Show>

          <Show when={props.version.loaders.length > 0}>
            <Field label={t('contentVersion.platforms')}>
              <ContentVersionBadgeList items={props.version.loaders} />
            </Field>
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
