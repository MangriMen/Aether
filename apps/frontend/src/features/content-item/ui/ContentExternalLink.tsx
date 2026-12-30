import type { Component } from 'solid-js';

import IconMdiOpenInNew from '~icons/mdi/open-in-new';

/** A page outside the app: the webview hands a new window to the system browser. */
export const ContentExternalLink: Component<{
  href: string;
  label: string | undefined;
}> = (props) => (
  <a
    class='
      gap-1.5 rounded-sm underline-offset-3 focus-visible:ring-2
      focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset
      inline-flex items-center underline decoration-foreground/40
      hover:decoration-current
    '
    href={props.href}
    target='_blank'
    rel='noreferrer'
  >
    {props.label}
    <IconMdiOpenInNew
      class='size-3.5 text-muted-foreground shrink-0'
      aria-hidden='true'
    />
  </a>
);
