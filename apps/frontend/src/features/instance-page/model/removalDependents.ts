import type { ContentFile } from '@/features/content';

import { getContentNameByPath } from './contentNameByPath';

export type RemovalDependent = {
  contentPath: string;
  name: string;
  isDisabled: boolean;
};

/**
 * The files that need what is removed, by the names the content list shows them under: the
 * enabled ones first, then those already disabled.
 */
export const toRemovalDependents = (
  contentPaths: readonly string[],
  contents: Readonly<Partial<Record<string, ContentFile>>>,
): RemovalDependent[] =>
  contentPaths
    .map((contentPath) => ({
      contentPath,
      name: getContentNameByPath(contentPath, contents),
      isDisabled: contents[contentPath]?.disabled ?? false,
    }))
    .sort(
      (a, b) =>
        Number(a.isDisabled) - Number(b.isDisabled) ||
        a.name.localeCompare(b.name),
    );
