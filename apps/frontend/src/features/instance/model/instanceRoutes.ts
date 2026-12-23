// The routes of the instance page, and the two URLs that show the settings dialog: over that page
// (INSTANCE_SETTINGS) and over the home page (INSTANCE_DIALOG).
export const INSTANCE_ROUTE_PATTERNS = {
  INSTANCE: '/instances/:id',
  INSTANCE_SETTINGS_REL: 'settings',
  get INSTANCE_SETTINGS() {
    return `${this.INSTANCE}/${this.INSTANCE_SETTINGS_REL}`;
  },
  INSTANCE_DIALOG: '/instance-settings/:id',
} as const;

export const INSTANCE_ROUTES = {
  INSTANCE: (id: string | number) => `/instances/${encodeURIComponent(id)}`,

  INSTANCE_SETTINGS: (id: string | number) =>
    `/instances/${encodeURIComponent(id)}/settings`,

  INSTANCE_DIALOG: (id: string | number) =>
    `/instance-settings/${encodeURIComponent(id)}`,
} as const;
