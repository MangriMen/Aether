import IconMdiAlert from '~icons/mdi/alert';
import { createMemo, For, Show, type Component } from 'solid-js';

import type { ContentItem } from '@/features/content';

import { useTranslation } from '@/shared/i18n';

import { categoryToKey, humanizeCategory } from '../model/contentCardFacts';
import { getContentCardTags } from '../model/contentCardTags';

export type ContentCardTagsProps = {
  item: ContentItem;
  /** Why the item does not fit the instance the page is for: said before the tags. */
  misfit?: string;
};

export const ContentCardTags: Component<ContentCardTagsProps> = (props) => {
  const [{ t }] = useTranslation();

  const categoryLabel = (category: string) =>
    // Most categories have a translation; a source may send any other.
    t(
      `content.categories.${categoryToKey(category)}` as 'content.categories.adventure',
    ) ?? humanizeCategory(category);

  const tags = createMemo(() => getContentCardTags(props.item, categoryLabel));

  return (
    // One line: a tag that does not fit wraps out of sight whole.
    <ul class='gap-1.5 mt-auto flex h-6 flex-wrap overflow-hidden'>
      <Show when={props.misfit}>
        <li class='gap-1 text-sm/6 bg-warning-soft text-warning-soft-foreground rounded-sm flex items-center px-2 whitespace-nowrap'>
          <IconMdiAlert class='shrink-0' />
          {props.misfit}
        </li>
      </Show>
      <For each={tags()}>
        {(tag) => (
          <li class='text-sm/6 bg-secondary/secondary text-muted-foreground rounded-sm px-2 whitespace-nowrap'>
            {tag}
          </li>
        )}
      </For>
    </ul>
  );
};
