import { useRunningInstancesContext, type Instance } from '@/features/instance';

/** Whether the game of an instance runs or is launched: its pack cannot be updated then. */
export const useIsGameOn = () => {
  const [, { get: getRunning }] = useRunningInstancesContext();

  return (id: Instance['id']) => {
    const running = getRunning(id);

    return Boolean(running?.isRunning || running?.isLoading);
  };
};
