import type { ContentFile } from '@/features/content';

import { getContentFileDisplayTitle } from '@/features/content';

export type RemovalDependent = {
  contentPath: string;
  name: string;
  isDisabled: boolean;
};

/** The files that need what is removed, by the names the content list shows them under. */
export const toRemovalDependents = (
  contentPaths: readonly string[],
  contents: readonly ContentFile[],
): RemovalDependent[] => {
  const byPath = new Map(contents.map((file) => [file.contentPath, file]));

  return contentPaths
    .map((contentPath) => {
      const file = byPath.get(contentPath);

      return {
        contentPath,
        // A file put there since the list was read is told by its own name.
        name: file
          ? getContentFileDisplayTitle(file)
          : (contentPath.split('/').at(-1) ?? contentPath),
        isDisabled: file?.disabled ?? false,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
};
