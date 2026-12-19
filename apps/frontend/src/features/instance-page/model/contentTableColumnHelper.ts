import { createColumnHelper } from '@tanstack/table-core';

import type { ContentFile } from '@/features/content';
import type { AppTableFeatures } from '@/shared/ui-kit';

export const contentTableColumnHelper = createColumnHelper<
  AppTableFeatures,
  ContentFile
>();
