import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent, JSX } from '@solidjs/web';

import { children, omit } from 'solid-js';

import { pick } from '@/shared/utils';

import type {
  TooltipTriggerProps,
  TooltipRootProps,
} from '../primitives/Tooltip';

import { Tooltip, TooltipContent, TooltipTrigger } from '../primitives/Tooltip';

export type CombinedTooltipProps<T extends ValidComponent = 'button'> = Omit<
  TooltipRootProps,
  'id'
> &
  TooltipTriggerProps<T> & {
    // Widened to the DOM `id` (`string | false`) so DOM props spread straight in.
    id?: JSX.HTMLAttributes<HTMLElement>['id'];
    label?: string | JSX.Element;
    disableTooltip?: boolean;
  };

// Typed against the root props so a Kobalte rename fails compilation instead of leaking into the trigger.
const TOOLTIP_ROOT_KEYS = [
  'getAnchorRect',
  'placement',
  'gutter',
  'shift',
  'flip',
  'slide',
  'overlap',
  'sameWidth',
  'fitViewport',
  'hideWhenDetached',
  'detachedPadding',
  'arrowPadding',
  'overflowPadding',
  'open',
  'defaultOpen',
  'onOpenChange',
  'triggerOnFocusOnly',
  'openDelay',
  'closeDelay',
  'skipDelayDuration',
  'ignoreSafeArea',
  'forceMount',
  'id',
] as const satisfies readonly (keyof TooltipRootProps)[];

export const CombinedTooltip = <T extends ValidComponent = 'button'>(
  props: PolymorphicProps<T, CombinedTooltipProps<T>>,
) => {
  const tooltipRoot = pick(props, TOOLTIP_ROOT_KEYS);
  const rest = omit(
    props,
    'label',
    'disableTooltip',
    'children',
    ...TOOLTIP_ROOT_KEYS,
  );
  const resolved = children(() => props.children);
  // A trigger with its own text already has a name; overriding it would hide that text from screen readers.
  const hasText = () =>
    resolved
      .toArray()
      .some(
        (node) =>
          typeof node === 'string' ||
          typeof node === 'number' ||
          (node instanceof Element && !!node.textContent?.trim()),
      );
  return (
    <Tooltip
      {...tooltipRoot}
      id={props.id || undefined}
      disabled={props.disableTooltip}
      // A controlled `open` would otherwise keep the content visible while disabled.
      open={props.disableTooltip ? false : props.open}
    >
      <TooltipTrigger
        // Kobalte sets aria-describedby only while the tooltip is open, so an icon-only trigger needs its own name.
        aria-label={
          typeof props.label === 'string' && !hasText()
            ? props.label
            : undefined
        }
        // On the element too: a menu or a popover is named by the id of its trigger.
        id={props.id || undefined}
        {...(rest as PolymorphicProps<T, TooltipTriggerProps<T>>)}
      >
        {resolved()}
      </TooltipTrigger>
      <TooltipContent class='max-w-[90vw]'>{props.label}</TooltipContent>
    </Tooltip>
  );
};
