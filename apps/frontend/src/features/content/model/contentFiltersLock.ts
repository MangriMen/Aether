/** What the instance gives for a filter, and whether the filter is still held at it. */
export interface ContentFilterLock {
  value: string;
  isLocked: boolean;
}

export interface ContentFiltersLock {
  gameVersion?: ContentFilterLock;
  loader?: ContentFilterLock;
}
