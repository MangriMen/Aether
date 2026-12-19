import type { ComponentProps } from '@solidjs/web';

import { createMemo, splitProps, type Component } from 'solid-js';

import type { ContentVersion } from '@/features/content';

import { cn } from '@/shared/utils';

export interface ContentVersionTypeBadgeProps {
  type: ContentVersion['versionType'];
  /** Shows the badge as a pill with this text, not as the square with the first letter. */
  label?: string;
}

const variants = {
  release: 'bg-release text-release-foreground',
  beta: 'bg-beta text-beta-foreground',
  alpha: 'bg-alpha text-alpha-foreground',
} as const;

type Variant = keyof typeof variants;

const variantsKeys = Object.keys(variants);

const isVariant = (value: unknown): value is Variant =>
  typeof value === 'string' && variantsKeys.includes(value as Variant);

export const ContentVersionTypeBadge: Component<
  ComponentProps<'div'> & ContentVersionTypeBadgeProps
> = (props) => {
  const [local, others] = splitProps(props, ['type', 'label', 'class']);

  const data = createMemo(() => {
    const firstLetter = local.type.charAt(0).toUpperCase();
    const typeKey = local.type.toLowerCase();

    return {
      firstLetter,
      typeKey,
    };
  });

  const variantClass = createMemo(() => {
    const key = data().typeKey;

    if (!key || !isVariant(key)) {
      return;
    }

    return variants[key];
  });

  return (
    <div
      class={cn(
        local.label
          ? `
            h-6 px-2.5 text-sm font-medium text-muted-foreground flex w-fit
            items-center rounded-full bg-muted
          `
          : `
            size-9 rounded-sm bg-muted text-base font-medium
            text-muted-foreground
            flex items-center justify-center
          `,
        local.class,
        {
          [variantClass() ?? '']: Boolean(variantClass()),
        },
      )}
      {...others}
    >
      {local.label ?? data().firstLetter}
    </div>
  );
};
