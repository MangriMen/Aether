import type { ParentComponent } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { cn } from '@/shared/utils';

/**
 * The part of a plugin's question that scrolls, between a title and buttons that stay. It takes
 * focus, or the keyboard could not scroll it while the focus trap is on.
 */
export const DialogScrollArea: ParentComponent<{ class?: string }> = (
  props,
) => {
  const [{ t }] = useTranslation();

  return (
    <div
      role='region'
      aria-label={t('plugin.dialogContent')}
      // A scroller has to be focusable to be scrolled by the keyboard.
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabindex={0}
      class={cn(
        `
          min-h-0 gap-3 py-2 pr-1 flex flex-col overflow-y-auto border-y
          focus-visible:ring-ring focus-visible:ring-2
          focus-visible:outline-none focus-visible:ring-inset
        `,
        props.class,
      )}
    >
      {props.children}
    </div>
  );
};
