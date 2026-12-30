import type { ContentItem } from '@/features/content';

import { MOD_LOADER_NAMES } from '@/features/minecraft';

import { summarizeGameVersions } from './contentCardFacts';

/** Loaders, game versions and categories, in the order the card shows them. */
export const getContentCardTags = (
  item: ContentItem,
  categoryLabel: (category: string) => string,
): string[] => {
  const versions = summarizeGameVersions(item.gameVersions ?? []);

  return [
    ...(item.loaders ?? []).map((loader) => MOD_LOADER_NAMES[loader]),
    ...(versions ? [versions] : []),
    ...(item.categories ?? []).map(categoryLabel),
  ];
};
