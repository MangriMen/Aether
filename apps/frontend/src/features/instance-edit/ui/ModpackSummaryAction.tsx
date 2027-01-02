import type { ParentComponent } from 'solid-js';

import { Button, type ButtonProps } from '@/shared/ui-kit';

/** Something to do about the pack, in line with the texts about it. */
export const ModpackSummaryAction: ParentComponent<
  Pick<ButtonProps, 'disabled' | 'loading'> & { onClick: () => void }
> = (props) => (
  <Button
    size='sm'
    variant='link'
    // Room between the ring and the letters, the text stays where it was.
    class='px-1 -mx-1 h-auto w-fit'
    disabled={props.disabled}
    loading={props.loading}
    onClick={() => props.onClick()}
  >
    {props.children}
  </Button>
);
