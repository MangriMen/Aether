import type { Component } from 'solid-js';

import { createMemo } from 'solid-js';

import { useMaxRam } from '@/features/settings';
import { useTranslation } from '@/shared/i18n';
import { isNil } from '@/shared/utils';

import { bytesToMegabytes, MIN_JRE_MEMORY } from '../model/memory';
import { MemoryInput } from './MemoryInput';
import { OverridableEntry } from './OverridableEntry';

/** Slider range shown while the amount of RAM is unknown. */
const FALLBACK_SLIDER_MAX = 32_768;

export type OverridableMemoryFieldProps = {
  value?: number;
  overridable?: boolean;
  isOverridden?: boolean;
  onChange?: (value: number) => void;
  onOverrideChange?: (value: boolean) => void;
};

export const OverridableMemoryField: Component<OverridableMemoryFieldProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  const maxRam = useMaxRam();

  const minMemory = createMemo(() => Math.max(Math.floor(MIN_JRE_MEMORY), 0));
  // Without RAM data (loading or failed) the value is not limited from above:
  // a guessed cap would silently lower a saved allocation.
  const ramMemory = createMemo(() => {
    const ram = maxRam.data()?.totalMemory;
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
    isNil(props.value) ? undefined : [props.value],
  );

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
    <OverridableEntry
      title={t('instanceSettings.memoryAllocation')}
      overridable={props.overridable}
      isInheritance={isInheritance()}
      overrideLabel={t('instanceSettings.customMemorySettings')}
      isOverridden={props.isOverridden}
      onOverrideChange={props.onOverrideChange}
    >
      <MemoryInput
        disabled={isInheritance()}
        value={value()}
        minValue={minMemory()}
        maxValue={sliderMaxMemory()}
        warningValue={warningMemory()}
        onChange={handleChangeMemory}
      />
    </OverridableEntry>
  );
};
