import type { Instance } from '@/features/instance';

import { closeToast, showToast } from '@/shared/ui-kit';

/** Toasts of one kind that stay until closed, one for an instance: a new one replaces it. */
export const createInstanceToasts = () => {
  const toasts = new Map<Instance['id'], number>();

  const close = (instanceId: Instance['id']) => {
    const toast = toasts.get(instanceId);

    if (toast !== undefined) {
      toasts.delete(instanceId);
      closeToast(toast);
    }
  };

  const show = (
    instanceId: Instance['id'],
    props: Omit<Parameters<typeof showToast>[0], 'persistent' | 'onDismiss'>,
  ) => {
    close(instanceId);

    const id = showToast({
      ...props,
      persistent: true,
      onDismiss: () => toasts.delete(instanceId),
    });

    toasts.set(instanceId, id);
  };

  return { close, show };
};
