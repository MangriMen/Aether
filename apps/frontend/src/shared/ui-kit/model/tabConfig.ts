import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

export type TabConfig<
  TValue extends string,
  // oxlint-disable-next-line @typescript-eslint/no-explicit-any
  TTabProps extends Record<string, any> = object,
> = {
  value: TValue;
  label: string;
  icon?: Component<ComponentProps<'svg'>>;
  component: Component<TTabProps>;
};
