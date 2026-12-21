import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createMemo, latest, Show, omit } from 'solid-js';

import { useMaxRam } from '@/features/settings';
import { useTranslation } from '@/shared/i18n';
import { cn } from '@/shared/utils';

import { bytesToMegabytes, MIN_JRE_MEMORY } from '../model/memory';
import { InheritanceLabel } from './InheritanceLabel';
import { MemoryInput } from './MemoryInput';
import { OverrideCheckbox } from './OverrideCheckbox';

/** Slider range shown while the amount of RAM is unknown. */
const FALLBACK_SLIDER_MAX = 32_768;

export type OverridableMemoryFieldProps = Omit<
  ComponentProps<'div'>,
  'onChange'
> & {
  value?: number;
  defaultValue?: number;
  overridable?: boolean;
  isOverridden?: boolean;
  onChange?: (value: number) => void;
  onOverrideChange?: (value: boolean) => void;
};

export const OverridableMemoryField: Component<OverridableMemoryFieldProps> = (
  props,
) => {
  const others = omit(
    props,
    'value',
    'defaultValue',
    'overridable',
    'isOverridden',
    'onChange',
    'onOverrideChange',
    'class',
  );

  const [{ t }] = useTranslation();

  const maxRam = useMaxRam();

  const minMemory = createMemo(() => Math.max(Math.floor(MIN_JRE_MEMORY), 0));
  // Without RAM data (loading or failed) the value is not limited from above:
  // a guessed cap would silently lower a saved allocation.
  const ramMemory = createMemo(() => {
    // `latest`: see `useSuspendingQuery` on a status always on screen.
    const ram = latest(() => maxRam.data?.totalMemory);
    const total = ram ? Number.parseInt(ram) : Number.NaN;

    return Number.isFinite(total) && total > 0
      ? Math.floor(bytesToMegabytes(total))
      : undefined;
  });
  const sliderMaxMemory = createMemo(
    () => ramMemory() ?? Math.max(FALLBACK_SLIDER_MAX, props.value ?? 0),
  );
  const warningMemory = createMemo(() => {
    const ram = ramMemory();
    return ram === undefined ? undefined : Math.floor(ram / 2);
  });

  const value = createMemo(() =>
    props.value != null ? [props.value] : undefined,
  );

  const defaultMemory = createMemo(() => {
    if (props.defaultValue === undefined) {
      return [minMemory()];
    }

    return [props.defaultValue];
  });

  const getClampedMemory = (value: number) => {
    return Math.max(minMemory(), Math.min(value, ramMemory() ?? value));
  };

  const handleChangeMemory = (value: number[]) => {
    const firstValue = value[0];

    if (!firstValue) {
      return;
    }

    props.onChange?.(getClampedMemory(firstValue));
  };

  const isInheritance = createMemo(
    () => props.overridable && !props.isOverridden,
  );

  return (
    <div class={cn('gap-1 flex flex-col', props.class)} {...others}>
      <InheritanceLabel
        label={t('instanceSettings.memoryAllocation')}
        inheritanceLabel={t('settings.usedFromDefaultSettings')}
        isInheritance={isInheritance()}
      />

      <Show when={props.overridable && props.isOverridden !== undefined}>
        <OverrideCheckbox
          label={t('instanceSettings.customMemorySettings')}
          checked={props.isOverridden}
          onOverrideChange={props.onOverrideChange}
        />
      </Show>

      <MemoryInput
        disabled={isInheritance()}
        value={value()}
        defaultValue={defaultMemory()}
        minValue={minMemory()}
        maxValue={sliderMaxMemory()}
        warningValue={warningMemory()}
        onChange={handleChangeMemory}
      />
    </div>
  );
};
