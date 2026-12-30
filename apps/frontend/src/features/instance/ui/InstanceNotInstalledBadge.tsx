import type { Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';

/**
 * Says so on the picture of a card, where the play button of an installed one comes up; the
 * button takes its place under the pointer.
 */
export const InstanceNotInstalledBadge: Component = () => {
  const [{ t }] = useTranslation();

  return (
    <span
      class='
        absolute inset-x-2 top-2 flex aspect-square items-end justify-center
        pb-1.5 select-none
        group-hover:opacity-0
      '
    >
      {/* By day the fill of the page is all but that of a card, so it is shaded; at night it is
          darker than a card as it is. */}
      <span
        class='
          bg-background/hard from-secondary/secondary to-secondary/secondary
          px-1.5 py-0.5 text-xs text-muted-foreground max-w-full truncate
          rounded-sm bg-linear-to-b
          dark:bg-none
        '
      >
        {t('instance.notInstalled')}
      </span>
    </span>
  );
};
