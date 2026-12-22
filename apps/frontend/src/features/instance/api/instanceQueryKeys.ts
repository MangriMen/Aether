export const instanceKeys = {
  all: ['instance'] as const,
  list: () => [...instanceKeys.all, 'list'] as const,
  // Under list, so what refreshes the list refreshes the broken ones too.
  broken: () => [...instanceKeys.list(), 'broken'] as const,
  get: (id: string) => [...instanceKeys.all, 'get', id] as const,
  dir: (id: string) => [...instanceKeys.get(id), 'dir'] as const,
  // Content of an instance belongs to the content queries; the key lives here so
  // that instance changes can invalidate it.
  content: (id: string) => ['content', 'instance', id] as const,
} as const;
