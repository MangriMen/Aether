import { CONTENT_ROUTES } from '@/features/content';

export type PageIdentity = {
  /** Tells pages apart: two addresses with one key show the same page. */
  key: string;
  /** The instance whose page it is. */
  instanceId?: string;
  /** The mod whose page it is, or whatever else of the catalog. */
  contentId?: string;
};

const INSTANCE_PATH = /^\/instances\/([^/]+)/;
const CONTENT_ITEM_PATH = /^\/content\/([^/]+)/;
// The home page and the settings dialog that is drawn over it.
const HOME_PATH = /^\/(instance-settings\/.*)?$/;

const decode = (segment: string): string => {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
};

/**
 * Which page an address shows. Settings dialogs, tabs of a mod and the query are all drawn on
 * a page, not pages of their own.
 */
export const getPageIdentity = (path: string): PageIdentity => {
  const [pathname = ''] = path.split(/[?#]/, 1);

  if (HOME_PATH.test(pathname)) {
    return { key: 'home' };
  }

  const segment = INSTANCE_PATH.exec(pathname)?.[1];

  if (segment) {
    const instanceId = decode(segment);

    return { key: `instance:${instanceId}`, instanceId };
  }

  const item = CONTENT_ITEM_PATH.exec(pathname)?.[1];

  if (item) {
    return { key: `content:${item}`, contentId: decode(item) };
  }

  return { key: pathname };
};

/**
 * What may fly between two different pages: the instance or the mod whose page is opened, else
 * the one whose page is left for where its card is, the home page or the catalog.
 */
export const getFlyingSubject = (
  from: PageIdentity,
  to: PageIdentity,
): string | undefined => {
  if (to.instanceId || to.contentId) {
    return to.instanceId ?? to.contentId;
  }

  if (to.key === 'home') {
    return from.instanceId;
  }

  return to.key === CONTENT_ROUTES.CONTENT ? from.contentId : undefined;
};
