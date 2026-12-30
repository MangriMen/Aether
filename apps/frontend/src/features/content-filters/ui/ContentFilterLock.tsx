import IconMdiClose from '~icons/mdi/close';
import IconMdiLock from '~icons/mdi/lock-outline';
import IconMdiUndo from '~icons/mdi/undo';
import { Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button, CombinedTooltip, IconButton } from '@/shared/ui-kit';

import type { FilterGroup } from '../model/filterGroups';

import { useLockPress } from '../lib/useLockPress';

export type ContentFilterLockProps = {
  group: FilterGroup;
  onChange: (isLocked: boolean) => void;
};

/** What the instance gives for a group: held with a lock that can be taken off and put back. */
export const ContentFilterLock: Component<ContentFilterLockProps> = (props) => {
  const [{ t }] = useTranslation();

  const lock = useLockPress(
    () => props.group.isLocked,
    (isLocked) => props.onChange(isLocked),
  );

  const announcement = () => {
    switch (lock.said()) {
      case false:
        return t('content.filters.unlocked', { group: props.group.title });
      case true:
        return t('content.filters.restored', {
          value: props.group.instanceValue,
        });
      default:
        return '';
    }
  };

  return (
    <div class='px-2 pb-2'>
      <Show
        when={props.group.isLocked}
        fallback={
          <Button
            ref={lock.setControl}
            variant='ghost'
            size='sm'
            class='max-w-full'
            leadingIcon={IconMdiUndo}
            onClick={lock.press}
          >
            <span class='min-w-0 truncate'>
              {t('content.filters.restore', {
                value: props.group.instanceValue,
              })}
            </span>
          </Button>
        }
      >
        <div class='gap-1 flex items-center'>
          {/* `aria-disabled`, not `disabled`: the keyboard reaches it and hears why. */}
          <CombinedTooltip
            label={t('content.filters.locked')}
            type='button'
            class='
              gap-2 rounded-md bg-sunken px-3 py-1.5 text-sm min-w-0 flex grow
              cursor-default items-center text-left border
              focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none
              focus-visible:ring-inset
            '
            aria-disabled='true'
          >
            <IconMdiLock class='size-4 text-muted-foreground shrink-0' />
            <span class='min-w-0 wrap-anywhere'>
              {props.group.instanceValue}
            </span>
            <span class='sr-only'>{t('content.filters.locked')}</span>
          </CombinedTooltip>
          <CombinedTooltip
            ref={lock.setControl}
            label={t('content.filters.unlock', {
              value: props.group.instanceValue,
            })}
            as={IconButton}
            variant='ghost'
            size='sm'
            class='shrink-0'
            icon={IconMdiClose}
            onClick={lock.press}
          />
        </div>
      </Show>
      <span role='status' class='sr-only'>
        {announcement()}
      </span>
    </div>
  );
};
