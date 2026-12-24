export const appSettingsKeys = {
  all: ['appSettings'] as const,
  get: () => [...appSettingsKeys.all, 'get'] as const,
} as const;
