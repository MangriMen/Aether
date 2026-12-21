import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createMemo, Errored, Loading, omit } from 'solid-js';

import { logError } from '@/shared/log';
import { ProgressCircle } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { lazyParseMarkdown, lazySanitizeText } from './parseMarkdown';

export type MarkdownRendererProps = ComponentProps<'div'> & {
  children: string;
};

export const MarkdownRenderer: Component<MarkdownRendererProps> = (props) => {
  const others = omit(props, 'children', 'class');

  const classes = () =>
    cn('prose dark:prose-invert max-w-none markdown', props.class);

  // Once rendered, the previous html stays on screen while the next text is parsed
  const sanitizedMarkdown = createMemo(async () =>
    lazySanitizeText(await lazyParseMarkdown(props.children)),
  );

  return (
    <Errored
      fallback={(error) => {
        logError('Failed to render markdown:', error());
        return (
          <div class={cn(classes(), 'whitespace-pre-wrap')} {...others}>
            {props.children}
          </div>
        );
      }}
    >
      <Loading fallback={<ProgressCircle />}>
        <div
          class={classes()}
          // Mute warning because we are use sanitized text in inner html
          // eslint-disable-next-line solid/no-innerhtml
          innerHTML={sanitizedMarkdown()}
          {...others}
        />
      </Loading>
    </Errored>
  );
};
