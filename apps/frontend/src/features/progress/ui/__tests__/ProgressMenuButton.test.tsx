import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';
import { renderWithLanguage } from '@/test/renderWithLanguage';

import type { ProgressEvent } from '../../model/progressEvent';

import { FINISHED_LINE_MS } from '../../lib/useFinishedCollapse';
import { useProgressStore } from '../../model/progressStore';
import { ProgressMenuButton } from '../ProgressMenuButton';

const runningBar = (id: string): ProgressEvent =>
  ({
    event: { type: 'minecraft_download', instanceName: 'Vanilla' },
    progressBarId: id,
    message: '',
    fraction: 0,
    stage: null,
    status: { type: 'running' },
    parentId: null,
    mirrorOf: null,
    bytesDone: null,
    bytesTotal: null,
    speed: null,
    cancel: null,
  }) as unknown as ProgressEvent;

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('ProgressMenuButton', () => {
  it('should_be_named_after_the_ongoing_tasks_when_rendered', () => {
    dispose = render(
      () => (
        <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
          <ProgressMenuButton />
        </I18nProvider>
      ),
      document.body,
    );

    expect(document.querySelector('button')?.getAttribute('aria-label')).toBe(
      'Ongoing tasks',
    );
  });

  it('should_list_the_ongoing_tasks_in_the_menu_when_it_opens', async () => {
    const [, setStore] = useProgressStore();
    setStore((draft) => {
      draft.payloads = {
        bar: {
          ...runningBar('bar'),
          event: { type: 'file_download', fileName: 'sodium.jar' },
        } as ProgressEvent,
      };
    });

    dispose = render(
      () => (
        <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
          <ProgressMenuButton />
        </I18nProvider>
      ),
      document.body,
    );
    flush();

    // A new bar opens the menu by itself.
    await vi.waitFor(() =>
      expect(document.querySelector('[role=dialog]')?.textContent).toContain(
        'sodium.jar',
      ),
    );

    setStore((draft) => {
      draft.payloads = {};
    });
  });

  it('should_move_the_focus_into_the_list_when_tab_is_pressed_on_its_button', async () => {
    const [, setStore] = useProgressStore();
    dispose = render(
      () => (
        <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
          <ProgressMenuButton />
        </I18nProvider>
      ),
      document.body,
    );
    const trigger = document.querySelector('button')!;
    // Opened by itself, with the focus left where it was.
    setStore((draft) => {
      draft.payloads = { bar: runningBar('bar') };
    });
    flush();
    const list = () => document.querySelector('[role=dialog]');
    await vi.waitFor(() => expect(list()).not.toBeNull());
    trigger.focus();

    const tab = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    trigger.dispatchEvent(tab);

    expect(document.activeElement).toBe(list());
    expect(tab.defaultPrevented).toBe(true);

    setStore((draft) => {
      draft.payloads = {};
    });
  });

  it('should_open_again_for_a_new_task_only_when_nothing_is_running', async () => {
    const [, setStore] = useProgressStore();
    dispose = render(
      () => (
        <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
          <ProgressMenuButton />
        </I18nProvider>
      ),
      document.body,
    );
    const trigger = document.querySelector('button')!;
    const isExpanded = () => trigger.getAttribute('aria-expanded');

    const add = (id: string) => {
      setStore((draft) => {
        draft.payloads[id] = runningBar(id);
      });
      flush();
    };

    add('first');
    await vi.waitFor(() => expect(isExpanded()).toBe('true'));
    trigger.click();
    flush();
    expect(isExpanded()).toBe('false');

    add('second');
    expect(isExpanded()).toBe('false');

    setStore((draft) => {
      draft.payloads['first']!.status = { type: 'done' };
      draft.payloads['second']!.status = { type: 'done' };
    });
    flush();
    add('third');

    await vi.waitFor(() => expect(isExpanded()).toBe('true'));

    setStore((draft) => {
      draft.payloads = {};
    });
  });

  it('should_hide_the_menu_at_once_when_the_last_task_is_cleared', async () => {
    const [, setStore] = useProgressStore();
    dispose = render(
      () => (
        <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
          <ProgressMenuButton />
        </I18nProvider>
      ),
      document.body,
    );
    setStore((draft) => {
      draft.payloads = { bar: runningBar('bar') };
    });
    flush();
    const menu = () => document.querySelector('[role=dialog]');
    await vi.waitFor(() => expect(menu()).not.toBeNull());

    // jsdom plays no exit animation, so the closed menu is caught by its class.
    const content = menu()!;
    setStore((draft) => {
      draft.payloads = {};
    });
    flush();

    expect(content.classList.contains('hidden')).toBe(true);
  });

  it('should_fill_and_name_the_button_only_while_a_task_is_running', () => {
    const [, setStore] = useProgressStore();
    setStore((draft) => {
      draft.payloads = { bar: { ...runningBar('bar'), fraction: 0.3 } };
    });
    dispose = render(
      () => (
        <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
          <ProgressMenuButton />
        </I18nProvider>
      ),
      document.body,
    );
    flush();
    const button = () => document.querySelector('button')!;
    const fill = () => button().querySelector('[data-progress-fill]');

    expect(fill()).not.toBeNull();
    expect(button().getAttribute('aria-label')).toBe(
      'Ongoing tasks: Vanilla, 30%',
    );

    setStore((draft) => {
      draft.payloads['other'] = { ...runningBar('other'), fraction: 0.5 };
    });
    flush();

    expect(button().getAttribute('aria-label')).toBe(
      'Ongoing tasks: Vanilla, 30%, +1',
    );

    setStore((draft) => {
      draft.payloads = {};
    });
  });

  it('should_not_name_a_cancelled_task_as_the_finished_one', () => {
    const [, setStore] = useProgressStore();
    const forge = {
      ...runningBar('other'),
      event: { type: 'minecraft_download', instanceName: 'Forge' },
    } as ProgressEvent;
    setStore((draft) => {
      draft.payloads = { bar: runningBar('bar'), other: forge };
    });
    dispose = render(
      () => (
        <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
          <ProgressMenuButton />
        </I18nProvider>
      ),
      document.body,
    );
    flush();

    setStore((draft) => {
      draft.payloads['other']!.status = { type: 'done' };
    });
    flush();
    setStore((draft) => {
      draft.payloads['bar']!.status = { type: 'cancelled' };
    });
    flush();

    expect(document.querySelector('button')?.getAttribute('aria-label')).toBe(
      'Ongoing tasks: Forge, Done',
    );

    setStore((draft) => {
      draft.payloads = {};
    });
  });

  it('should_name_the_finished_task_and_then_fold_into_the_icon', () => {
    vi.useFakeTimers();
    const [, setStore] = useProgressStore();
    setStore((draft) => {
      draft.payloads = { bar: runningBar('bar'), other: runningBar('other') };
    });
    dispose = render(
      () => (
        <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
          <ProgressMenuButton />
        </I18nProvider>
      ),
      document.body,
    );
    flush();
    const button = () => document.querySelector('button')!;

    setStore((draft) => {
      draft.payloads['bar']!.status = { type: 'done' };
      draft.payloads['other']!.status = { type: 'done' };
    });
    flush();

    expect(button().querySelector('[data-progress-fill]')).toBeNull();
    expect(button().getAttribute('aria-label')).toBe(
      'Ongoing tasks: Vanilla, Done',
    );

    vi.advanceTimersByTime(FINISHED_LINE_MS);
    flush();

    expect(button().getAttribute('aria-label')).toBe('Ongoing tasks: Done, 2');
    // The line stays in the button to fade out as it narrows.
    const lineElement = button().querySelector('[data-progress-line]')!;
    expect(lineElement.classList.contains('opacity-0')).toBe(true);
    expect(button().textContent).toBe('Vanilla2');

    setStore((draft) => {
      draft.payloads['third'] = runningBar('third');
    });
    flush();

    expect(button().getAttribute('aria-label')).toBe(
      'Ongoing tasks: Vanilla, 0%',
    );

    setStore((draft) => {
      draft.payloads = {};
    });
    vi.useRealTimers();
  });
});

const failedStatus = {
  type: 'failed',
  error: { type: 'application', payload: { code: 'INTERNAL' } },
} as unknown as ProgressEvent['status'];

const namedBar = (id: string, instanceName: string): ProgressEvent =>
  ({
    ...runningBar(id),
    event: { type: 'minecraft_download', instanceName },
  }) as ProgressEvent;

describe('ProgressMenuButton with errors', () => {
  const [, setStore] = useProgressStore();
  const button = () => document.querySelector('button')!;
  const label = () => button().getAttribute('aria-label');
  const sign = () => button().querySelector('[data-error-sign]');
  const isRed = () => button().classList.contains('bg-destructive');
  const isFolded = () => button().classList.contains('w-14');

  const update = (change: Parameters<typeof setStore>[0]) => {
    setStore(change);
    flush();
  };

  const add = (id: string, name: string) =>
    update((draft) => {
      draft.payloads[id] = namedBar(id, name);
    });

  const fail = (...ids: string[]) =>
    update((draft) => {
      for (const id of ids) {
        draft.payloads[id]!.status = failedStatus;
      }
    });

  const fold = () => {
    vi.advanceTimersByTime(FINISHED_LINE_MS);
    flush();
  };

  const mount = () => renderWithLanguage(() => <ProgressMenuButton />);

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    update((draft) => {
      draft.payloads = {};
    });
    vi.useRealTimers();
  });

  it('should_name_a_single_failed_task_on_red_and_then_fold_staying_red', () => {
    mount();
    add('bar', 'Vanilla');
    fail('bar');

    expect(isRed()).toBe(true);
    expect(isFolded()).toBe(false);
    expect(button().textContent).toBe('Vanilla1');
    expect(label()).toBe('Ongoing tasks: Vanilla, Errors: 1');
    // One color with the text, as the check of a success.
    expect(sign()!.getAttribute('class')).not.toContain('text-destructive');
    expect(sign()!.getAttribute('class')).not.toContain('bg-');

    fold();

    expect(isFolded()).toBe(true);
    expect(isRed()).toBe(true);
    expect(label()).toBe('Ongoing tasks: Errors: 1');

    vi.advanceTimersByTime(FINISHED_LINE_MS * 10);
    flush();
    expect(isRed()).toBe(true);
    expect(button().classList.contains('hidden')).toBe(false);
  });

  it('should_count_several_errors_and_say_it_only_once', () => {
    mount();
    add('first', 'Vanilla');
    add('second', 'Forge');
    fail('first', 'second');

    expect(button().textContent).toBe('Errors: 22');
    expect(label()).toBe('Ongoing tasks: Errors: 2');

    fold();
    expect(label()).toBe('Ongoing tasks: Errors: 2');
  });

  it('should_count_only_the_failed_when_others_have_succeeded', () => {
    mount();
    add('first', 'Vanilla');
    add('second', 'Forge');
    update((draft) => {
      draft.payloads['first']!.status = { type: 'done' };
    });
    fail('second');

    expect(isRed()).toBe(true);
    expect(button().textContent).toBe('Forge1');
  });

  it('should_keep_the_line_of_the_work_and_tell_of_the_error_beside_it', () => {
    mount();
    add('bad', 'Forge');
    add('good', 'Vanilla');
    fail('bad');

    expect(isRed()).toBe(false);
    expect(button().querySelector('[data-progress-fill]')).not.toBeNull();
    expect(sign()!.getAttribute('class')).toContain(
      'text-destructive-soft-foreground',
    );
    expect(label()).toBe('Ongoing tasks: Vanilla, 0%, Errors: 1');
  });

  it('should_show_the_line_again_for_a_new_error', () => {
    mount();
    add('first', 'Vanilla');
    fail('first');
    fold();

    // Both changes in one go: the end stays a failure all along.
    update((draft) => {
      draft.payloads['second'] = {
        ...namedBar('second', 'Forge'),
        status: failedStatus,
      };
    });

    expect(isFolded()).toBe(false);
    expect(button().textContent).toBe('Errors: 22');

    fold();
    expect(isFolded()).toBe(true);
  });

  it('should_stay_folded_when_one_of_the_errors_is_cleared', () => {
    mount();
    add('first', 'Vanilla');
    add('second', 'Forge');
    fail('first', 'second');
    fold();

    update((draft) => {
      delete draft.payloads['second'];
    });

    expect(isFolded()).toBe(true);
    expect(label()).toBe('Ongoing tasks: Errors: 1');
  });

  it('should_drop_the_red_when_a_retry_runs_and_hide_when_cleared', () => {
    mount();
    add('bar', 'Vanilla');
    fail('bar');
    fold();

    add('retry', 'Vanilla');
    update((draft) => {
      delete draft.payloads['bar'];
    });

    expect(isRed()).toBe(false);
    expect(isFolded()).toBe(false);

    fail('retry');
    expect(isFolded()).toBe(false);
    expect(isRed()).toBe(true);

    update((draft) => {
      draft.payloads = {};
    });
    expect(button().classList.contains('hidden')).toBe(true);
  });

  const hoverTooltips = async () => {
    button().dispatchEvent(
      new PointerEvent('pointerenter', { pointerType: 'mouse' }),
    );
    await vi.advanceTimersByTimeAsync(1000);
    flush();

    return [...document.querySelectorAll('[role=tooltip]')].map(
      (tooltip) => tooltip.textContent,
    );
  };

  /** A failure with the list closed: it opened by itself, and over it there is no tooltip. */
  const showFailure = () => {
    mount();
    add('bar', 'Vanilla');
    fail('bar');
    button().click();
    flush();
  };

  it.each([
    [false, []],
    [true, ['Vanilla']],
  ])(
    'should_hold_a_tooltip_only_for_a_cut_name (cut: %s)',
    async (isCut, tooltips) => {
      const width = vi
        .spyOn(Element.prototype, 'scrollWidth', 'get')
        .mockReturnValue(isCut ? 300 : 0);
      showFailure();

      expect(await hoverTooltips()).toEqual(tooltips);
      width.mockRestore();
    },
  );

  it('should_tell_of_the_error_in_the_tooltip_of_the_folded_button', async () => {
    showFailure();
    fold();

    expect(await hoverTooltips()).toEqual(['Ongoing tasks: Errors: 1']);
  });
});
