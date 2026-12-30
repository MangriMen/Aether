import type { Component } from 'solid-js';

import { formatRelativeTime, formatTime } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip } from '@/shared/ui-kit';

/** How long ago a project was updated, with the exact time on hover. */
export const ContentCardDate: Component<{ date: string; href: string }> = (
  props,
) => {
  const [{ t, locale }] = useTranslation();

  return (
    <span class='relative'>
      <span class='sr-only'>{t('content.updated')}</span>
      {formatRelativeTime(props.date, locale())}
      {/*
        Above the link stretched over the card, so it can be hovered; a link to
        the same page, so a click here still opens it. For the pointer only:
        the card's own link serves the keyboard and screen readers.
      */}
      <CombinedTooltip
        as='a'
        href={props.href}
        tabindex={-1}
        aria-hidden='true'
        label={formatTime(props.date, locale())}
        placement='top'
        class='inset-0 absolute z-20'
      />
    </span>
  );
};
