import IconMdiChevronDown from '~icons/mdi/chevron-down';
import {
  createSignal,
  createUniqueId,
  Show,
  untrack,
  type Component,
} from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { LoadError } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { selectedOptions, type FilterGroup } from '../model/filterGroups';
import { ContentFilterLock } from './ContentFilterLock';
import { ContentFilterOptions } from './ContentFilterOptions';

export type ContentFilterGroupProps = {
  group: FilterGroup;
  onToggle: (value: string) => void;
  onLockChange: (isLocked: boolean) => void;
};

export const ContentFilterGroup: Component<ContentFilterGroupProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  // Untracked: a function would be followed, and a change of the picks would undo what the user
  // opened or closed.
  const [isOpen, setOpen] = createSignal(
    untrack(() => !props.group.isClosedAtFirst),
  );
  const bodyId = createUniqueId();

  const summary = () =>
    selectedOptions(props.group)
      .map(({ label }) => label)
      .join(', ');

  return (
    <section class='py-1 shrink-0 border-t first:border-t-0'>
      <h3>
        <button
          type='button'
          class='
            gap-2 rounded-sm px-2 py-1.5 text-sm font-semibold flex w-full
            items-center text-left
            hover:bg-accent/hover
            focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none
            focus-visible:ring-inset
          '
          aria-expanded={isOpen() ? 'true' : 'false'}
          aria-controls={bodyId}
          onClick={() => setOpen((open) => !open)}
        >
          <span class='min-w-0 wrap-anywhere' dir='auto'>
            {props.group.title}
          </span>
          {/* What a closed group holds is not hidden with it. */}
          <span class='min-w-0 font-normal text-muted-foreground grow truncate'>
            {isOpen() ? '' : summary()}
          </span>
          <IconMdiChevronDown
            class={cn('size-4 duration-small shrink-0 transition-transform', {
              'rotate-180': isOpen(),
            })}
          />
        </button>
      </h3>
      <div id={bodyId}>
        <Show when={isOpen()}>
          <Show when={props.group.onRetry}>
            <LoadError
              variant='inline'
              message={t('content.filters.valuesUnavailable')}
              onRetry={() => props.group.onRetry?.()}
            />
          </Show>
          <Show when={props.group.instanceValue !== undefined}>
            <ContentFilterLock
              group={props.group}
              onChange={props.onLockChange}
            />
          </Show>
          <Show when={!props.group.isLocked}>
            <ContentFilterOptions
              group={props.group}
              onToggle={props.onToggle}
            />
          </Show>
        </Show>
      </div>
    </section>
  );
};
