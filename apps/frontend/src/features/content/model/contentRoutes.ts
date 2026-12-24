// The routes of the content page: the browser, an item in it, and a version of that item. The
// patterns are relative to the route they nest in; keep them in step with CONTENT_ROUTES.
export const CONTENT_ROUTE_PATTERNS = {
  CONTENT: '/content',
  CONTENT_ITEM_REL: '/:contentId',
  CONTENT_ITEM_VERSIONS_REL: '/versions/:versionId?',
  get CONTENT_ITEM_VERSIONS() {
    return `${this.CONTENT}${this.CONTENT_ITEM_REL}${this.CONTENT_ITEM_VERSIONS_REL}`;
  },
} as const;

export const CONTENT_ROUTES = {
  CONTENT: CONTENT_ROUTE_PATTERNS.CONTENT,

  CONTENT_ITEM: (id: string) => `/content/${encodeURIComponent(id)}`,
  CONTENT_ITEM_VERSIONS: (id: string) =>
    `/content/${encodeURIComponent(id)}/versions`,
  CONTENT_VERSION: (contentId: string, versionId: string) =>
    `/content/${encodeURIComponent(contentId)}/versions/${encodeURIComponent(versionId)}`,
} as const;
