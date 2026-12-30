import { createMemo, createSignal, flush } from 'solid-js';

import {
  groupDependencies,
  markEnabled,
  type InstallPreview,
} from '../model/installPreview';

/**
 * The groups of what comes along, with what was enabled from among them already counted as there:
 * an answer asked about before that does not know it.
 */
export const useEnabledDependencies = (
  preview: () => InstallPreview,
  instanceId: () => string,
) => {
  const [enabled, setEnabled] = createSignal<ReadonlySet<string>>(new Set());
  let root: HTMLElement | undefined;

  const keyOf = (contentPath: string) => `${instanceId()}/${contentPath}`;

  const groups = createMemo(() => {
    const { dependencies } = preview();
    const paths = dependencies.flatMap(({ contentPath }) =>
      contentPath && enabled().has(keyOf(contentPath)) ? [contentPath] : [],
    );

    return groupDependencies(markEnabled(dependencies, new Set(paths)));
  });

  const markAsEnabled = (contentPath: string) => {
    const buttons = () => [
      ...(root?.querySelectorAll<HTMLElement>('[data-enable]') ?? []),
    ];
    const hadFocus = root?.contains(document.activeElement);
    const pressed = buttons().indexOf(document.activeElement as HTMLElement);

    setEnabled((current) => new Set(current).add(keyOf(contentPath)));
    flush();

    // The pressed button has gone with its row: the focus goes to the one that took its place.
    if (hadFocus && !root?.contains(document.activeElement)) {
      const left = buttons();

      (left[Math.min(pressed, left.length - 1)] ?? left[0] ?? root)?.focus();
    }
  };

  return {
    groups,
    markAsEnabled,
    rootRef: (element: HTMLElement) => (root = element),
  };
};
