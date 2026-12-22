export const javaKeys = {
  all: ['java'] as const,
  list: () => [...javaKeys.all, 'list'] as const,
  activeInstallations: () =>
    [...javaKeys.all, 'getActiveInstallations'] as const,
} as const;
