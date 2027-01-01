import type { ContentFile } from '@/features/content';

import { getContentFileDisplayTitle } from '@/features/content';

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
    .map((contentPath) => {
      const file = contents[contentPath];

      return {
        contentPath,
        // A file put there since the list was read is told by its own name.
        name: file
          ? getContentFileDisplayTitle(file)
          : (contentPath.split('/').at(-1) ?? contentPath),
        isDisabled: file?.disabled ?? false,
      };
    })
    .sort(
      (a, b) =>
        Number(a.isDisabled) - Number(b.isDisabled) ||
        a.name.localeCompare(b.name),
    );
