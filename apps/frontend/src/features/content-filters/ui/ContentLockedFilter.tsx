import IconMdiLock from '~icons/mdi/lock-outline';
import { type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip } from '@/shared/ui-kit';

import type { FilterGroup } from '../model/filterGroups';

export type ContentLockedFilterProps = {
  group: FilterGroup;
};

/** What the instance gives: shown, and not to be taken back. */
export const ContentLockedFilter: Component<ContentLockedFilterProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  const value = () =>
    props.group.options
      .filter((option) => props.group.selected.includes(option.value))
      .map(({ label }) => label)
      .join(', ') || props.group.selected.join(', ');

  return (
    <div class='px-2 pb-2'>
      {/* `aria-disabled`, not `disabled`: the keyboard reaches it and hears why. */}
      <CombinedTooltip
        label={t('content.filters.locked')}
        type='button'
        class='
          gap-2 rounded-md bg-sunken px-3 py-1.5 text-sm flex w-full
          cursor-default items-center text-left border
          focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none
          focus-visible:ring-inset
        '
        aria-disabled='true'
      >
        <IconMdiLock class='size-4 text-muted-foreground shrink-0' />
        <span class='min-w-0 wrap-anywhere'>{value()}</span>
        <span class='sr-only'>{t('content.filters.locked')}</span>
      </CombinedTooltip>
    </div>
  );
};
