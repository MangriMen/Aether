import IconMdiFilterVariant from '~icons/mdi/filter-variant';
import { Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';

export type ContentFiltersButtonProps = {
  ref?: (element: HTMLElement) => void;
  panelId: string;
  isOpen: boolean;
  selectedCount: number;
  onClick: () => void;
};

export const ContentFiltersButton: Component<ContentFiltersButtonProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  return (
    <Button
      ref={(element: HTMLElement) => props.ref?.(element)}
      variant='secondary'
      leadingIcon={IconMdiFilterVariant}
      aria-expanded={props.isOpen ? 'true' : 'false'}
      // The panel is not on the page while closed.
      aria-controls={props.isOpen ? props.panelId : undefined}
      onClick={() => props.onClick()}
    >
      {t('content.filters.title')}
      <Show when={props.selectedCount > 0}>
        <span
          class='
            rounded-full bg-primary px-1.5 text-xs/5 text-primary-foreground
            tabular-nums min-w-5 text-center
          '
          aria-hidden='true'
        >
          {props.selectedCount}
        </span>
        <span class='sr-only'>
          {t('content.filters.selected', { count: props.selectedCount })}
        </span>
      </Show>
    </Button>
  );
};
