import type { ComponentProps, JSX } from '@solidjs/web';

import { type Component, omit } from 'solid-js';

import { type ContentType } from '@/features/content';
import { cn } from '@/shared/utils';

import { ContentSearch } from './ContentSearch';

export type ContentSearchCardProps = Omit<ComponentProps<'div'>, 'children'> & {
  searchQuery?: string;
  onSearch: (query: string) => void;
  contentType?: ContentType;
  inputRef?: (element: HTMLInputElement) => void;
  /** What stands beside the search: the order, the pages, the filters. */
  children?: JSX.Element;
};

export const ContentSearchCard: Component<ContentSearchCardProps> = (props) => {
  const others = omit(
    props,
    'searchQuery',
    'onSearch',
    'contentType',
    'inputRef',
    'children',
    'class',
  );

  return (
    <div class={cn('gap-2 flex flex-wrap', props.class)} {...others}>
      <ContentSearch
        class='w-auto min-w-48 flex-1'
        value={props.searchQuery ?? ''}
        contentType={props.contentType}
        onSearch={props.onSearch}
        inputProps={{
          ref: (element: HTMLInputElement) => props.inputRef?.(element),
        }}
      />
      <div class='gap-2 flex flex-wrap justify-end'>{props.children}</div>
    </div>
  );
};
