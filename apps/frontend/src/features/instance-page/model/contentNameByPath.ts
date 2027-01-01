import type { ContentFile } from '@/features/content';

import { getContentFileDisplayTitle } from '@/features/content';

/** The name the content list shows a file under. */
export const getContentNameByPath = (
  contentPath: string,
  contents: Readonly<Partial<Record<string, ContentFile>>>,
): string => {
  const file = contents[contentPath];

  // A file put there since the list was read is told by its own name.
  return file
    ? getContentFileDisplayTitle(file)
    : (contentPath.split('/').at(-1) ?? contentPath);
};
