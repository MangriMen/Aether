import type { JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

/** A label over its value, so that a long value has the whole width of the card. */
export const ContentField: Component<{
  label: string | undefined;
  children: JSX.Element;
}> = (props) => (
  <div class='gap-1 flex flex-col'>
    <dt class='text-sm text-muted-foreground'>{props.label}</dt>
    <dd class='min-w-0 wrap-anywhere'>{props.children}</dd>
  </div>
);
