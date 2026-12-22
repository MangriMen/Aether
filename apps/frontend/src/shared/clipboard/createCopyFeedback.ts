import { createSignal, onCleanup } from 'solid-js';

import { copyText } from './copyText';

const FEEDBACK_MS = 2000;

/** Copying that a control reports in place: `copied` holds for a moment after a successful write. */
export const createCopyFeedback = () => {
  const [copied, setCopied] = createSignal(false);

  let timer: ReturnType<typeof setTimeout> | undefined;

  const copy = async (text: string) => {
    if (!(await copyText(text))) {
      return;
    }

    clearTimeout(timer);
    setCopied(true);
    timer = setTimeout(() => setCopied(false), FEEDBACK_MS);
  };

  onCleanup(() => clearTimeout(timer));

  return { copied, copy };
};
