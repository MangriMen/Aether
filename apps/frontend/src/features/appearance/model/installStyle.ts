/** How the blocks of an install arrive. The values are stored: do not rename them. */
export const INSTALL_STYLES = {
  /** They fall from above. */
  Fall: 'fall',
  /** They appear in place. */
  Set: 'set',
} as const;

export type StoredInstallStyle =
  (typeof INSTALL_STYLES)[keyof typeof INSTALL_STYLES];

export const isInstallStyle = (value: unknown): value is StoredInstallStyle =>
  Object.values<unknown>(INSTALL_STYLES).includes(value);
