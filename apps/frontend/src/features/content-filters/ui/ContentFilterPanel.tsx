import IconMdiClose from '~icons/mdi/close';
import { For, Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import {
  Button,
  CombinedTooltip,
  IconButton,
  LoadError,
  Skeleton,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { FilterGroup } from '../model/filterGroups';

import { ContentFilterGroup } from './ContentFilterGroup';

const SKELETON_ROWS = Array.from({ length: 6 });

export type ContentFilterPanelProps = {
  id: string;
  ref?: (element: HTMLElement) => void;
  /** Over the list, not beside it. */
  isOver: boolean;
  /** What was found, if the source says how much. */
  found: string | undefined;
  selectedCount: number;
  groups: FilterGroup[];
  isLoading: boolean;
  isFailed: boolean;
  isPartial: boolean;
  isRetrying: boolean;
  onToggle: (group: FilterGroup, value: string) => void;
  onLockChange: (group: FilterGroup, isLocked: boolean) => void;
  onReset: () => void;
  onRetry: () => void;
  onClose: () => void;
};

export const ContentFilterPanel: Component<ContentFilterPanelProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  return (
    <aside
      id={props.id}
      ref={(element: HTMLElement) => props.ref?.(element)}
      aria-label={t('content.filters.title')}
      tabindex={-1}
      class={cn(
        `
          rounded-md mb-page order-last flex min-h-0 w-64 flex-col border
          outline-none
          focus-visible:ring-ring focus-visible:ring-2 focus-visible:ring-inset
        `,
        {
          'bg-surface shrink-0': !props.isOver,
          'bg-popover text-popover-foreground absolute inset-y-0 right-0 z-10 w-72 max-w-full shadow-md':
            props.isOver,
        },
      )}
    >
      <div class='gap-1 py-1 pr-1 pl-3 flex shrink-0 items-center border-b'>
        {/* Wrapped, not cut: the count is the point of the line. */}
        <span class='text-sm text-muted-foreground min-w-0 grow'>
          {props.found ?? t('content.filters.title')}
        </span>
        <Button
          class='px-2'
          variant='ghost'
          size='sm'
          disabled={props.selectedCount === 0}
          onClick={() => props.onReset()}
        >
          {t('content.filters.reset')}
        </Button>
        <CombinedTooltip
          label={t('content.filters.close')}
          as={IconButton}
          variant='ghost'
          size='sm'
          icon={IconMdiClose}
          onClick={() => props.onClose()}
        />
      </div>

      {/* `relative`: the hidden inputs of the checkboxes scroll with their rows. */}
      <div class='p-2 relative flex min-h-0 grow flex-col overflow-y-auto overscroll-contain'>
        <Show
          when={!props.isLoading}
          fallback={
            <div class='gap-2 p-2 flex flex-col' aria-hidden='true'>
              <For each={SKELETON_ROWS}>
                {() => <Skeleton radius={4} height={24} />}
              </For>
            </div>
          }
        >
          {/* Drawn anew only for another key: a group stays open and keeps the focus. */}
          <For each={props.groups} keyed={(group) => group.key}>
            {(group) => (
              <ContentFilterGroup
                group={group()}
                onToggle={(value) => props.onToggle(group(), value)}
                onLockChange={(isLocked) =>
                  props.onLockChange(group(), isLocked)
                }
              />
            )}
          </For>
          <Show when={props.isFailed || props.isPartial}>
            <LoadError
              class='mt-2'
              message={t(
                props.isFailed
                  ? 'content.filters.unavailable'
                  : 'content.filters.categoriesUnavailable',
              )}
              onRetry={() => props.onRetry()}
              retrying={props.isRetrying}
            />
          </Show>
        </Show>
      </div>
    </aside>
  );
};
