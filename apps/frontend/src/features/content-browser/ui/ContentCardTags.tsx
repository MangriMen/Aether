import { createMemo, For, type Component } from 'solid-js';

import type { ContentItem } from '@/features/content';

import { MOD_LOADER_NAMES } from '@/features/minecraft';
import { useTranslation } from '@/shared/i18n';

import {
  categoryToKey,
  humanizeCategory,
  summarizeGameVersions,
} from '../model/contentCardFacts';

export type ContentCardTagsProps = {
  item: ContentItem;
};

export const ContentCardTags: Component<ContentCardTagsProps> = (props) => {
  const [{ t }] = useTranslation();

  const categoryLabel = (category: string) =>
    // Most categories have a translation; a source may send any other.
    t(
      `content.categories.${categoryToKey(category)}` as 'content.categories.adventure',
    ) ?? humanizeCategory(category);

  const tags = createMemo(() => {
    const versions = summarizeGameVersions(props.item.gameVersions ?? []);

    return [
      ...(props.item.loaders ?? []).map((loader) => MOD_LOADER_NAMES[loader]),
      ...(versions ? [versions] : []),
      ...(props.item.categories ?? []).map(categoryLabel),
    ];
  });

  return (
    // One line: a tag that does not fit wraps out of sight whole.
    <ul class='gap-1.5 flex h-6 flex-wrap overflow-hidden'>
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
