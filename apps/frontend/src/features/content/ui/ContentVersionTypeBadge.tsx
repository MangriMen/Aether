import type { ComponentProps } from '@solidjs/web';

import { createMemo, type Component, omit } from 'solid-js';

import { cn } from '@/shared/utils';

import type { ContentVersion } from '../model/contentItem';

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
  const others = omit(props, 'type', 'label', 'class');

  const data = createMemo(() => {
    const firstLetter = props.type.charAt(0).toUpperCase();
    const typeKey = props.type.toLowerCase();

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
        {
          [`
            h-6 px-2.5 text-sm font-medium text-muted-foreground flex w-fit
            items-center rounded-full bg-muted
          `]: Boolean(props.label),
          [`
            size-9 rounded-sm bg-muted text-base font-medium
            text-muted-foreground
            flex items-center justify-center
          `]: !props.label,
        },
        props.class,
        {
          [variantClass() ?? '']: Boolean(variantClass()),
        },
      )}
      {...others}
    >
      {props.label ?? data().firstLetter}
    </div>
  );
};
