import type { ComponentProps } from '@solidjs/web';

import { createMemo, Show, type Component, omit } from 'solid-js';

import type { CombinedTextFieldProps } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import { CombinedTextField } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { InheritanceLabel } from './InheritanceLabel';
import { OverrideCheckbox } from './OverrideCheckbox';

export type OverridableLaunchArgsFieldProps = Omit<
  ComponentProps<'div'>,
  'onChange' | 'onBlur'
> & {
  value: string | null | undefined;
  defaultValue?: string;
  onChange?: (value: string | null) => void;
  inputProps?: CombinedTextFieldProps['inputProps'];
  overridable?: boolean;
  onOverrideChange?: (value: boolean) => void;
  isOverridden?: boolean;
};

export const OverridableLaunchArgsField: Component<
  OverridableLaunchArgsFieldProps
> = (props) => {
  const others = omit(
    props,
    'value',
    'defaultValue',
    'onChange',
    'inputProps',
    'overridable',
    'onOverrideChange',
    'isOverridden',
    'class',
  );

  const [{ t }] = useTranslation();

  const value = createMemo(() => props.value ?? props.defaultValue ?? '');

  const isInheritance = createMemo(
    () => props.overridable && !props.isOverridden,
  );

  return (
    <div class={cn('gap-1 flex flex-col', props.class)} {...others}>
      <InheritanceLabel
        label={t('instanceSettings.javaArguments')}
        inheritanceLabel={t('settings.usedFromDefaultSettings')}
        isInheritance={isInheritance()}
      />
      <Show when={props.overridable && props.isOverridden !== undefined}>
        <OverrideCheckbox
          class='mb-1'
          label={t('instanceSettings.customArguments')}
          checked={props.isOverridden}
          onOverrideChange={props.onOverrideChange}
        />
      </Show>
      <CombinedTextField
        disabled={isInheritance()}
        value={value()}
        onChange={props.onChange}
        inputProps={{
          type: 'text',
          'aria-label': t('instanceSettings.javaArguments'),
          placeholder: t('instanceSettings.enterArguments'),
          ...props.inputProps,
        }}
      />
    </div>
  );
};
