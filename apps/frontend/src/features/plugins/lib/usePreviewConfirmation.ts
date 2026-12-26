import { createMemo, type Accessor } from 'solid-js';

/** The part of an answered query this needs. */
type PreviewQuery<T> = {
  data: Accessor<T | undefined>;
  error: Accessor<unknown>;
  isFetching: Accessor<boolean>;
  refetch: () => void;
};

type PreviewConfirmationOptions<T> = {
  /** Whether the answer is for what is on screen now; without it any answer is. */
  isCurrent?: (preview: T) => boolean;
  /** Acts on exactly what was shown. Reports its own failure and rejects with it. */
  onConfirm: (preview: T) => Promise<void>;
};

/**
 * Lets the user confirm what a preview shows, and nothing else: a preview being read again, or one
 * whose last read failed, is not `ready`, because the answer kept from before may no longer hold.
 * A confirmation runs once at a time; after a failed one the preview is read and shown again.
 */
export const usePreviewConfirmation = <T extends object>(
  preview: PreviewQuery<T>,
  options: PreviewConfirmationOptions<T>,
) => {
  const ready = createMemo(() => {
    const data = preview.data();

    return data &&
      !preview.isFetching() &&
      !preview.error() &&
      (options.isCurrent?.(data) ?? true)
      ? data
      : undefined;
  });

  // Not `isPending` of the mutation: a second click can come before it is seen.
  let isConfirming = false;

  const confirm = async () => {
    const shown = ready();

    if (!shown || isConfirming) {
      return;
    }

    isConfirming = true;

    try {
      await options.onConfirm(shown);
    } catch {
      preview.refetch();
    } finally {
      isConfirming = false;
    }
  };

  return { ready, confirm };
};
