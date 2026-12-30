import { type ContentItem, summarizeGameVersions } from '@/features/content';
import { MOD_LOADER_NAMES } from '@/features/minecraft';

/** Loaders, game versions and categories, in the order the card shows them. */
export const getContentCardTags = (
  item: ContentItem,
  categoryLabel: (category: string) => string,
  /** Said beside the loaders of a project that is a datapack too. */
  datapackLabel: string,
): string[] => {
  const versions = summarizeGameVersions(item.gameVersions ?? []);

  return [
    ...(item.loaders ?? []).map((loader) => MOD_LOADER_NAMES[loader]),
    ...(item.alsoDatapack ? [datapackLabel] : []),
    ...(versions ? [versions] : []),
    ...(item.categories ?? []).map(categoryLabel),
  ];
};
