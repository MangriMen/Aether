import type { Instance } from '@/features/instance';

import { closeToast } from '@/shared/ui-kit';

interface StayingToast {
  persistent: boolean;
  onDismiss: () => void;
}

/**
 * Toasts of one kind that stay until closed, one for an instance: a new one replaces it.
 * `showOne` shows one and returns its id.
 */
export const createInstanceToasts = <P extends object>(
  showOne: (props: P & StayingToast) => number,
) => {
  const toasts = new Map<Instance['id'], number>();

  const close = (instanceId: Instance['id']) => {
    const toast = toasts.get(instanceId);

    if (toast !== undefined) {
      toasts.delete(instanceId);
      closeToast(toast);
    }
  };

  const show = (instanceId: Instance['id'], props: P) => {
    close(instanceId);

    const id = showOne({
      ...props,
      persistent: true,
      onDismiss: () => toasts.delete(instanceId),
    });

    toasts.set(instanceId, id);
  };

  return { close, show };
};
