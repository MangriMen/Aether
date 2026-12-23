// The URLs that show the instance settings dialog, over the home page and over the instance page.
export const INSTANCE_ROUTE_PATTERNS = {
  INSTANCE_SETTINGS: '/instances/:id/settings',
  INSTANCE_DIALOG: '/instance-settings/:id',
} as const;

export const INSTANCE_ROUTES = {
  INSTANCE: (id: string | number) => `/instances/${encodeURIComponent(id)}`,

  INSTANCE_SETTINGS: (id: string | number) =>
    `/instances/${encodeURIComponent(id)}/settings`,

  INSTANCE_DIALOG: (id: string | number) =>
    `/instance-settings/${encodeURIComponent(id)}`,
} as const;
