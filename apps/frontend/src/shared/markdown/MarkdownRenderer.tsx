import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createEffect, createSignal, onCleanup, Show, omit } from 'solid-js';

import { ProgressCircle } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { lazyParseMarkdown, lazySanitizeText } from './parseMarkdown';

export type MarkdownRendererProps = ComponentProps<'div'> & {
  children: string;
};

export const MarkdownRenderer: Component<MarkdownRendererProps> = (props) => {
  const others = omit(props, 'children', 'class');

  // Keeps the last rendered html while the next text is being parsed
  const [sanitizedMarkdown, setSanitizedMarkdown] = createSignal<string>();

  createEffect(() => {
    const text = props.children;
    let stale = false;
    onCleanup(() => {
      stale = true;
    });

    void lazyParseMarkdown(text)
      .then((parsed) => lazySanitizeText(parsed))
      .then((html) => {
        if (!stale) {
          setSanitizedMarkdown(html);
        }
      });
  });

  return (
    <Show when={Boolean(sanitizedMarkdown())} fallback={<ProgressCircle />}>
      <div
        class={cn('prose dark:prose-invert max-w-none markdown', props.class)}
        // Mute warning because we are use sanitized text in inner html
        // eslint-disable-next-line solid/no-innerhtml
        innerHTML={sanitizedMarkdown()}
        {...others}
      />
    </Show>
  );
};
