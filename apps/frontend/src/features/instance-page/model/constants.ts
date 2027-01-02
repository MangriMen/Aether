import type { AtomicContentType } from '@/features/content';

import { ContentType } from '@/features/content';

/** The extensions a file of each type may have, for the file dialog. */
export const OPEN_EXTENSIONS_BY_CONTENT_TYPE: Record<
  AtomicContentType,
  string[]
> = {
  [ContentType.Mod]: ['jar'],
  [ContentType.DataPack]: ['zip'],
  [ContentType.ResourcePack]: ['zip'],
  [ContentType.ShaderPack]: ['zip'],
};
