import {
  createEffect,
  createMemo,
  createSignal,
  untrack,
  type Accessor,
} from 'solid-js';

import { ARM_DELAY_MS } from './useCommandApprovalGuard';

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
  /** For a question that may open over another one, under a click meant for that one. */
  isHeldAtFirst?: boolean;
  /** Acts on exactly what was shown. Reports its own failure and rejects with it. */
  onConfirm: (preview: T) => Promise<void>;
};

/**
 * Lets the user confirm what a preview shows, and nothing else: a preview being read again, or one
 * whose last read failed, is not `ready`, because the answer kept from before may no longer hold.
 * A confirmation runs once at a time; after a failed one the preview is read and shown again. It
 * may then show something else in the same place, so a second click meant for the first one must
 * not reach it: `canConfirm` waits a moment.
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

  const [failure, setFailure] = createSignal<unknown>();
  const [isHeld, setHeld] = createSignal(
    untrack(() => options.isHeldAtFirst ?? false),
  );
  const canConfirm = () => ready() !== undefined && !isHeld();

  createEffect(
    () => isHeld() && ready() !== undefined,
    (isShownAgain) => {
      if (!isShownAgain) {
        return;
      }

      const timer = setTimeout(() => setHeld(false), ARM_DELAY_MS);

      return () => clearTimeout(timer);
    },
  );

  // Not `isPending` of the mutation: a second click can come before it is seen.
  let isConfirming = false;

  const confirmWith = async (act: (preview: T) => Promise<void>) => {
    const shown = ready();

    if (!shown || !canConfirm() || isConfirming) {
      return;
    }

    isConfirming = true;
    setFailure(undefined);

    try {
      await act(shown);
    } catch (error) {
      setFailure(error);
      setHeld(true);
      preview.refetch();
    } finally {
      isConfirming = false;
    }
  };

  return {
    ready,
    canConfirm,
    confirm: () => confirmWith(options.onConfirm),
    /** For a question with more than one way to say yes: all of them wait alike. */
    confirmWith,
    /** What the last confirmation failed with. */
    failure,
  };
};
