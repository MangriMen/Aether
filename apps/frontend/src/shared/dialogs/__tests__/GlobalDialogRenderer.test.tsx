import type { DialogRootProps } from '@kobalte/core/dialog';

import { render } from 'solid-js/web';
import { afterEach, describe, expect, it } from 'vitest';

import { closeDialog, showDialog } from '../globalDialog';
import { GlobalDialogRenderer } from '../GlobalDialogRenderer';

const ID = 'test-dialog';

// A stand-in for a dialog: shows whether the renderer has it open.
const StubDialog = (props: DialogRootProps) => (
  <div data-testid='stub'>{props.open ? 'open' : 'closed'}</div>
);

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

const mount = () => {
  const container = document.createElement('div');
  document.body.append(container);
  dispose = render(() => <GlobalDialogRenderer />, container);
  return () => container.querySelector('[data-testid="stub"]')?.textContent;
};

describe('GlobalDialogRenderer', () => {
  it('should_open_a_kept_dialog_again_after_it_was_closed', () => {
    const state = mount();

    showDialog(ID, StubDialog, null, true);
    expect(state()).toBe('open');

    closeDialog(ID, true);
    expect(state()).toBe('closed');

    showDialog(ID, StubDialog, null, true);
    expect(state()).toBe('open');
  });
});
