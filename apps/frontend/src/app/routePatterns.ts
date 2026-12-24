import { APP_ROUTES } from '@/app/shell';
import { CONTENT_ROUTES } from '@/features/content';
import { INSTANCE_ROUTE_PATTERNS } from '@/features/instance';

// Patterns for Route definition. The content item ones are written by hand:
// keep them in step with the link builders in CONTENT_ROUTES.
export const ROUTE_PATTERNS = {
  HOME: APP_ROUTES.HOME,
  CONTENT: CONTENT_ROUTES.CONTENT,
  CONTENT_ITEM_REL: '/:contentId',
  CONTENT_ITEM_VERSIONS_REL: '/versions/:versionId?',
  INSTANCE: INSTANCE_ROUTE_PATTERNS.INSTANCE,
  INSTANCE_SETTINGS_REL: INSTANCE_ROUTE_PATTERNS.INSTANCE_SETTINGS_REL,
  INSTANCE_DIALOG: INSTANCE_ROUTE_PATTERNS.INSTANCE_DIALOG,
} as const;
