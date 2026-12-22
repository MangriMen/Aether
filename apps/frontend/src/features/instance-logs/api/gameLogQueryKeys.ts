export const gameLogKeys = {
  all: ['gameLog'] as const,
  sources: (instanceId: string) =>
    [...gameLogKeys.all, instanceId, 'sources'] as const,
} as const;
