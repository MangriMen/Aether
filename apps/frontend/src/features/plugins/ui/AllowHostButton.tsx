import { createSignal, onFlush, type Component } from 'solid-js';

import { Button } from '@/shared/ui-kit';

export interface AllowHostButtonProps {
  label: string;
  /**
   * Gives the plugin the host; rejects when nothing was given: the grant failed (it reports that
   * itself) or the user did not confirm.
   */
  onAllow: () => Promise<unknown>;
}

/**
 * Lets a plugin reach the host it was refused, from the error that says so. Once the host is
 * given the button stays off: it is not taken back by pressing again.
 */
export const AllowHostButton: Component<AllowHostButtonProps> = (props) => {
  const [state, setState] = createSignal<'idle' | 'pending' | 'allowed'>(
    'idle',
  );

  const allow = async () => {
    // `mutate` is a transaction in query 6 and holds writes still queued when it starts, so the
    // busy state would show only once the grant is over.
    onFlush(() => setState('pending'));

    try {
      await props.onAllow();
      setState('allowed');
    } catch {
      setState('idle');
    }
  };

  return (
    <Button
      size='sm'
      // A long host wraps: cut off, it would lose the end that names the site.
      class='h-auto max-w-full w-fit whitespace-normal wrap-anywhere'
      loading={state() === 'pending'}
      // Not `disabled`: that would drop the focus of the keyboard.
      aria-disabled={state() === 'allowed' ? 'true' : undefined}
      onClick={() => {
        if (state() === 'idle') {
          void allow();
        }
      }}
    >
      {props.label}
    </Button>
  );
};
