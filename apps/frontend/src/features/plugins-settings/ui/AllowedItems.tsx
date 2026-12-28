import type { ComponentProps, JSX } from '@solidjs/web';

import { Show, omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { LabeledField } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

const labeledFieldClass = 'px-1 text-sm';
const labelClass = 'font-normal';

export interface AllowedItemsProps extends ComponentProps<'div'> {
  label?: string;
  fixedItems?: JSX.Element;
  customItems?: JSX.Element;
}

export const AllowedItems = (props: AllowedItemsProps) => {
  const others = omit(props, 'label', 'fixedItems', 'customItems');

  const [{ t }] = useTranslation();

  return (
    <LabeledField
      label={<span class='text-base font-medium'>{props.label}</span>}
      role='group'
      aria-label={props.label}
      {...others}
    >
      <Show when={props.fixedItems}>
        {(fixedItems) => (
          <LabeledField
            class={labeledFieldClass}
            label={<span class={labelClass}>{t('plugins.fromPlugin')}</span>}
          >
            {fixedItems()}
          </LabeledField>
        )}
      </Show>

      <LabeledField
        class={cn(labeledFieldClass)}
        label={<span class={labelClass}>{t('plugins.custom')}</span>}
      >
        <Show when={props.customItems}>{props.customItems}</Show>
      </LabeledField>
    </LabeledField>
  );
};
