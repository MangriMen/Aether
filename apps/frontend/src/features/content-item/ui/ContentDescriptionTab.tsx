import type { ComponentProps } from '@solidjs/web';

import { createMemo, omit, Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { MarkdownRenderer } from '@/shared/markdown';
import { cn } from '@/shared/utils';

import type { ContentItemPageTabProps } from '../model/contentItemPageTabs';

import { getContentFacts, hasContentFacts } from '../model/contentFacts';
import { ContentFacts } from './ContentFacts';

export type ContentDescriptionTabProps = ComponentProps<'div'> &
  ContentItemPageTabProps;

export const ContentDescriptionTab: Component<ContentDescriptionTabProps> = (
  props,
) => {
  const others = omit(props, 'item', 'class');

  const [{ t }] = useTranslation();

  const facts = createMemo(() => {
    const data = props.item && getContentFacts(props.item);

    return data && hasContentFacts(data) ? data : undefined;
  });

  return (
    <div class={cn('flex flex-col', props.class)} {...others}>
      <div class='page-end min-h-0 @container flex-1 overflow-y-auto'>
        <Show when={props.item}>
          {(item) => (
            <div
              class={cn('gap-6 grid grid-cols-1 items-start', {
                '@3xl:grid-cols-[minmax(0,1fr)_16rem]': Boolean(facts()),
              })}
            >
              {/* Only the text is narrowed: a wider line is hard to read. */}
              <article class='min-w-0 max-w-200'>
                <Show
                  when={item().longDescription?.trim()}
                  fallback={
                    <p class='text-muted-foreground'>
                      {t('content.item.noDescription')}
                    </p>
                  }
                >
                  {/* Untrimmed: a leading indent makes a code block. */}
                  <MarkdownRenderer
                    // Room for the focus ring of a link at the edge: the block clips.
                    class='px-0.5'
                    children={item().longDescription ?? ''}
                  />
                </Show>
              </article>
              <Show when={facts()}>
                {(data) => <ContentFacts facts={data()} />}
              </Show>
            </div>
          )}
        </Show>
      </div>
    </div>
  );
};
