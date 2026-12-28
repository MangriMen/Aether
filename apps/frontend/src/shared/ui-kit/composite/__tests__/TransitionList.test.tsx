import { render } from '@solidjs/web';
import { createSignal, flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TransitionList } from '../TransitionList';

type Row = { id: number; label: string };

let dispose: (() => void) | undefined;

const mount = (
  initial: Row[],
  transitionStyle = 'transition-duration: 200ms',
) => {
  const [rows, setRows] = createSignal(initial);
  dispose = render(
    () => (
      <ul>
        <TransitionList
          each={rows()}
          getKey={(row) => row.id}
          name='row'
          fallback={<li data-testid='empty'>empty</li>}
        >
          {(row) => (
            <li data-id={row().id} style={transitionStyle}>
              {row().label}
            </li>
          )}
        </TransitionList>
      </ul>
    ),
    document.body,
  );
  flush();

  // Solid 2 queues writes: apply each one before the test looks at the DOM.
  return (next: Row[]) => {
    setRows(next);
    flush();
  };
};

// Fake timers do not flush Solid; apply what the timer callbacks wrote.
const advance = (ms: number) => {
  vi.advanceTimersByTime(ms);
  flush();
};

const ids = () =>
  [...document.querySelectorAll('li[data-id]')].map((el) =>
    el.getAttribute('data-id'),
  );

const find = (id: number) =>
  document.querySelector<HTMLElement>(`li[data-id="${id}"]`)!;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
  vi.useRealTimers();
});

describe('TransitionList', () => {
  it('should_render_the_fallback_when_there_are_no_items', () => {
    mount([]);

    expect(document.querySelector('[data-testid=empty]')).not.toBeNull();
  });

  it('should_not_mark_items_present_at_mount_as_entering', () => {
    // The class is gone right after it is added, so only the call shows it
    const added = vi.spyOn(DOMTokenList.prototype, 'add');

    mount([{ id: 1, label: 'a' }]);

    expect(added).not.toHaveBeenCalledWith('row-enter');
    added.mockRestore();
  });

  it('should_clear_the_enter_class_of_an_added_item_so_the_transition_runs', () => {
    const setRows = mount([{ id: 1, label: 'a' }]);
    const added = vi.spyOn(DOMTokenList.prototype, 'add');

    setRows([
      { id: 1, label: 'a' },
      { id: 2, label: 'b' },
    ]);

    expect(added).toHaveBeenCalledWith('row-enter');
    expect(find(2).classList.contains('row-enter')).toBe(false);
    added.mockRestore();
  });

  it('should_keep_a_removed_item_until_its_transition_ends', () => {
    const setRows = mount([
      { id: 1, label: 'a' },
      { id: 2, label: 'b' },
    ]);
    const leaving = find(1);

    setRows([{ id: 2, label: 'b' }]);

    expect(ids()).toEqual(['1', '2']);
    expect(leaving.classList.contains('row-exit-active')).toBe(true);
    expect(leaving.classList.contains('row-exit-to')).toBe(true);

    leaving.dispatchEvent(new Event('transitionend'));
    flush();

    expect(ids()).toEqual(['2']);
  });

  it('should_ignore_transitionend_bubbling_from_a_descendant', () => {
    const setRows = mount([{ id: 1, label: 'a' }]);
    const leaving = find(1);
    const child = document.createElement('span');
    leaving.append(child);

    setRows([]);
    child.dispatchEvent(new Event('transitionend', { bubbles: true }));
    flush();

    expect(ids()).toEqual(['1']);
  });

  it('should_remove_a_leaving_item_by_timeout_when_transitionend_never_fires', () => {
    const setRows = mount([{ id: 1, label: 'a' }]);

    setRows([]);
    advance(300);

    expect(ids()).toEqual([]);
  });

  it('should_remove_a_removed_item_at_once_when_it_has_no_transition', () => {
    const setRows = mount([{ id: 1, label: 'a' }], 'transition-duration: 0s');

    setRows([]);

    expect(ids()).toEqual([]);
    expect(document.querySelector('[data-testid=empty]')).not.toBeNull();
  });

  it('should_keep_a_leaving_item_in_its_place_when_another_is_added', () => {
    const setRows = mount([
      { id: 1, label: 'a' },
      { id: 2, label: 'b' },
      { id: 3, label: 'c' },
    ]);

    setRows([
      { id: 1, label: 'a' },
      { id: 3, label: 'c' },
      { id: 4, label: 'd' },
    ]);

    expect(ids()).toEqual(['1', '2', '3', '4']);
  });

  it('should_cancel_the_exit_when_the_item_comes_back', () => {
    const setRows = mount([{ id: 1, label: 'a' }]);
    const element = find(1);

    setRows([]);
    setRows([{ id: 1, label: 'a' }]);
    advance(300);

    expect(ids()).toEqual(['1']);
    expect(find(1)).toBe(element);
    expect(element.classList.contains('row-exit-to')).toBe(false);
  });

  it('should_not_restart_the_exit_timer_when_the_list_changes_while_an_item_leaves', () => {
    const setRows = mount([
      { id: 1, label: 'a' },
      { id: 2, label: 'b' },
    ]);

    setRows([{ id: 2, label: 'b' }]);
    advance(150);
    setRows([
      { id: 2, label: 'b' },
      { id: 3, label: 'c' },
    ]);
    advance(150);

    expect(ids()).toEqual(['2', '3']);
  });

  it('should_animate_an_item_out_again_after_it_left_and_came_back', () => {
    const setRows = mount([{ id: 1, label: 'a' }]);

    setRows([]);
    advance(300);
    setRows([{ id: 1, label: 'a' }]);
    setRows([]);

    expect(ids()).toEqual(['1']);
    expect(find(1).classList.contains('row-exit-to')).toBe(true);
  });

  it('should_update_a_kept_item_in_place_when_its_data_changes', () => {
    const setRows = mount([{ id: 1, label: 'a' }]);
    const element = find(1);

    setRows([{ id: 1, label: 'changed' }]);

    expect(find(1)).toBe(element);
    expect(element.textContent).toBe('changed');
  });

  it('should_not_leave_leaving_items_behind_after_rapid_add_and_remove', () => {
    const setRows = mount([]);

    setRows([{ id: 1, label: 'a' }]);
    setRows([]);
    advance(300);

    expect(ids()).toEqual([]);
  });
});
