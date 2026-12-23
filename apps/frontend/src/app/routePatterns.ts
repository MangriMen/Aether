import { APP_ROUTES } from '@/app/shell';
import { CONTENT_ROUTES } from '@/features/content';
import { INSTANCE_ROUTE_PATTERNS } from '@/features/instance';

// Patterns for Route definition. Static paths come from the route builders,
// so a page and the links to it cannot drift apart.
export const ROUTE_PATTERNS = {
  HOME: APP_ROUTES.HOME,
  CONTENT: CONTENT_ROUTES.CONTENT,
  CONTENT_ITEM_REL: '/:contentId',
  CONTENT_ITEM_VERSIONS_REL: '/versions/:versionId?',
  INSTANCE: INSTANCE_ROUTE_PATTERNS.INSTANCE,
  INSTANCE_SETTINGS_REL: INSTANCE_ROUTE_PATTERNS.INSTANCE_SETTINGS_REL,
  INSTANCE_DIALOG: INSTANCE_ROUTE_PATTERNS.INSTANCE_DIALOG,
} as const;
