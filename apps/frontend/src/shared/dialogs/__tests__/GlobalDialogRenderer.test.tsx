import type { DialogRootProps } from '@kobalte/core/dialog';

import { render } from '@solidjs/web';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { settle } from '@/test/settle';

import { closeDialog, showDialog, useGlobalDialog } from '../globalDialog';
import { GlobalDialogRenderer } from '../GlobalDialogRenderer';

const id = 'test-dialog';
const CLOSE_TIMEOUT_MS = 200;

// A stand-in for a dialog: shows whether the renderer has it open.
const StubDialog = (props: DialogRootProps) => (
  <div data-testid='stub'>{props.open ? 'open' : 'closed'}</div>
);

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
  vi.clearAllTimers();
  vi.useRealTimers();

  // The dialogs are a module-level store: empty it, so what one test leaves the next does not see.
  const [, setStore] = useGlobalDialog();
  setStore((store) => {
    store.dialogs = {};
  });
  settle();
});

const mount = () => {
  const container = document.createElement('div');
  document.body.append(container);
  dispose = render(() => <GlobalDialogRenderer />, container);

  return () => {
    settle();
    return container.querySelector('[data-testid="stub"]')?.textContent;
  };
};

describe('GlobalDialogRenderer', () => {
  it('should_open_a_kept_dialog_again_after_it_was_closed', () => {
    const state = mount();

    showDialog(id, StubDialog, null, true);
    expect(state()).toBe('open');

    closeDialog(id, true);
    expect(state()).toBe('closed');

    showDialog(id, StubDialog, null, true);
    expect(state()).toBe('open');
  });

  it('should_remove_a_closed_dialog_after_the_timeout_and_show_it_again', () => {
    vi.useFakeTimers();
    const state = mount();

    showDialog(id, StubDialog);
    closeDialog(id, false, CLOSE_TIMEOUT_MS);
    expect(state()).toBe('closed');

    vi.advanceTimersByTime(CLOSE_TIMEOUT_MS);
    expect(state()).toBeUndefined();

    showDialog(id, StubDialog);
    expect(state()).toBe('open');
  });

  it('should_keep_a_dialog_shown_again_before_its_removal', () => {
    vi.useFakeTimers();
    const state = mount();

    showDialog(id, StubDialog);
    closeDialog(id, false, CLOSE_TIMEOUT_MS);
    showDialog(id, StubDialog);

    vi.advanceTimersByTime(CLOSE_TIMEOUT_MS);
    expect(state()).toBe('open');
  });

  it('should_take_the_new_props_alone_when_shown_again', () => {
    const [store] = useGlobalDialog();
    mount();

    showDialog<DialogRootProps>(id, StubDialog, { modal: true }, true);
    closeDialog(id, true);
    showDialog<DialogRootProps>(id, StubDialog, { preventScroll: true }, true);
    settle();

    expect(store.dialogs[id]?.props).toEqual({ preventScroll: true });
  });

  // A type check: tsc fails the unused `@ts-expect-error` if the props become optional.
  it('should_not_type_check_a_dialog_without_its_required_props', () => {
    const NamedDialog = (props: DialogRootProps & { name: string }) => (
      <div>{props.name}</div>
    );

    const show = () => {
      // @ts-expect-error the props are missing
      showDialog(id, NamedDialog);
      // @ts-expect-error `null` is not the props
      showDialog(id, NamedDialog, null);
      showDialog(id, NamedDialog, { name: 'a' });
    };

    expect(show).toBeTypeOf('function');
  });

  it('should_keep_the_other_dialogs_when_one_fails_to_render', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});

    const BrokenDialog = () => {
      throw new Error('boom');
    };

    const state = mount();

    showDialog(id, StubDialog);
    showDialog('broken', BrokenDialog);

    expect(state()).toBe('open');
    expect(document.body.querySelector('[role="alert"]')).not.toBeNull();
    error.mockRestore();
  });

  it('should_close_a_dialog_shown_in_the_same_tick', () => {
    vi.useFakeTimers();
    const state = mount();

    showDialog(id, StubDialog);
    closeDialog(id, false, CLOSE_TIMEOUT_MS);
    expect(state()).toBe('closed');

    vi.advanceTimersByTime(CLOSE_TIMEOUT_MS);
    expect(state()).toBeUndefined();
  });
});
