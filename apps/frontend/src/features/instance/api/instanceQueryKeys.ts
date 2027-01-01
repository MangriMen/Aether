import type { PackInfoDto } from '@/platform/bindings/instance';

export const instanceKeys = {
  all: ['instance'] as const,
  list: () => [...instanceKeys.all, 'list'] as const,
  // Under list, so what refreshes the list refreshes the broken ones too.
  broken: () => [...instanceKeys.list(), 'broken'] as const,
  // Under list too: a removal takes the pin with it.
  pinned: () => [...instanceKeys.list(), 'pinned'] as const,
  // And this one: a new instance with the id of a removed one is not in its groups.
  groups: () => [...instanceKeys.list(), 'groups'] as const,
  get: (id: string) => [...instanceKeys.all, 'get', id] as const,
  dir: (id: string) => [...instanceKeys.get(id), 'dir'] as const,
  packFiles: (id: string) => [...instanceKeys.get(id), 'packFiles'] as const,
  // Content of an instance belongs to the content queries; the key lives here so
  // that instance changes can invalidate it.
  content: (id: string) => ['content', 'instance', id] as const,
  // Not under `get`: every instance event invalidates that, and a check goes to the network.
  packUpdates: (id: string) => [...instanceKeys.all, 'packUpdate', id] as const,
  packUpdate: (id: string, packInfo: PackInfoDto | null | undefined) =>
    [
      ...instanceKeys.packUpdates(id),
      packInfo?.providerId.pluginId,
      packInfo?.providerId.capabilityId,
      packInfo?.modpackId,
      packInfo?.version,
    ] as const,
} as const;
