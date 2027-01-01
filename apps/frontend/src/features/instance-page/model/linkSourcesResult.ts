import type { ContentFile, LinkedContentSources } from '@/features/content';

import { getContentNameByPath } from './contentNameByPath';

type ResultFile = {
  contentPath: string;
  name: string;
  /** It has its source: shown to tell what the others are copies of. */
  isLinked: boolean;
};

export type ResultGroup = {
  kind: 'notFound' | 'copies' | 'otherLoader' | 'unchecked';
  /** How many files were left without a source. */
  count: number;
  /** One list, or one per project for the copies. */
  lists: ResultFile[][];
};

/** What the search left without a source, by the reason; a reason with no files is left out. */
export const toResultGroups = (
  result: LinkedContentSources,
  contents: Readonly<Partial<Record<string, ContentFile>>>,
): ResultGroup[] => {
  const toFiles = (paths: string[], isLinked = false): ResultFile[] =>
    paths
      .map((contentPath) => ({
        contentPath,
        name: getContentNameByPath(contentPath, contents),
        isLinked,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

  const toGroup = (
    kind: ResultGroup['kind'],
    paths: string[],
  ): ResultGroup => ({ kind, count: paths.length, lists: [toFiles(paths)] });

  return [
    toGroup('notFound', result.notFound),
    {
      kind: 'copies' as const,
      count: result.copies.reduce((sum, { files }) => sum + files.length, 0),
      lists: result.copies.map(({ linked, files }) => [
        ...toFiles(linked, true),
        ...toFiles(files),
      ]),
    },
    toGroup('otherLoader', result.otherLoader),
    toGroup('unchecked', result.unchecked),
  ].filter(({ count }) => count > 0);
};
