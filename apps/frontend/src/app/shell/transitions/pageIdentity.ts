export type PageIdentity = {
  /** Tells pages apart: two addresses with one key show the same page. */
  key: string;
  /** The instance whose page it is. */
  instanceId?: string;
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

  return { key: item ? `content:${item}` : pathname };
};

/**
 * The instance whose picture may fly between two pages: the one whose page is opened, else the
 * one whose page is left for the home page.
 */
export const getFlyingInstance = (
  from: PageIdentity,
  to: PageIdentity,
): string | undefined => {
  if (from.key === to.key) {
    return undefined;
  }

  return to.instanceId ?? (to.key === 'home' ? from.instanceId : undefined);
};
