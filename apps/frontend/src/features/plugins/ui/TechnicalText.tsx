import type { Component } from 'solid-js';

import { cn } from '@/shared/utils';

import { showInvisible } from '../model/pluginText';

export type TechnicalTextProps = {
  value: string;
  class?: string;
};

/**
 * A program, argument, host or path that came from a plugin, shown as data: left to right
 * whatever letters it holds, with what is not seen written out and long words broken.
 */
export const TechnicalText: Component<TechnicalTextProps> = (props) => (
  <bdi
    dir='ltr'
    class={cn('font-mono wrap-anywhere whitespace-pre-wrap', props.class)}
  >
    {showInvisible(props.value)}
  </bdi>
);
