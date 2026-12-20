import type { ComponentProps, ValidComponent } from '@solidjs/web';

type StrictKeys = 'id' | 'tabindex' | 'disabled' | 'class';

/**
 * DOM props of `T` in the shape Kobalte roots and the ui-kit wrappers accept, for components that
 * spread their props into one. Solid 2 lets `id`, `tabindex` and `disabled` take `false` (drop
 * the attribute), `disabled` take `""` and `class` take a class list; Kobalte types them without
 * those values, and the wrappers take `class` as a string.
 */
export type KobalteDomProps<T extends ValidComponent> = Omit<
  ComponentProps<T>,
  StrictKeys
> & {
  id?: string;
  tabindex?: string | number;
  disabled?: boolean;
  class?: string;
};
