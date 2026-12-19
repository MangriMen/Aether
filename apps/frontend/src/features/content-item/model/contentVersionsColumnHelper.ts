import { createColumnHelper } from '@tanstack/table-core';

import type { ContentVersion } from '@/features/content';
import type { AppTableFeatures } from '@/shared/ui-kit';

export const contentVersionsColumnHelper = createColumnHelper<
  AppTableFeatures,
  ContentVersion
>();
