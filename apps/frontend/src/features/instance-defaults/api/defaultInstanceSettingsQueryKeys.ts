export const defaultInstanceSettingsKeys = {
  all: ['defaultInstanceSettings'] as const,
  get: () => [...defaultInstanceSettingsKeys.all, 'get'] as const,
} as const;
