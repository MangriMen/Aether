/** Why the settings of an instance do not offer to delete it right now. */
export type RemovalReason = 'running' | 'launching' | 'removing';

/** An install is no reason: the removal calls it off. */
export const getRemovalReason = (
  running:
    | { isLoading: boolean; isRunning: boolean; isLaunching?: boolean }
    | undefined,
): RemovalReason | undefined => {
  if (running?.isRunning) {
    return 'running';
  }

  if (running?.isLaunching) {
    return 'launching';
  }

  return running?.isLoading ? 'removing' : undefined;
};
