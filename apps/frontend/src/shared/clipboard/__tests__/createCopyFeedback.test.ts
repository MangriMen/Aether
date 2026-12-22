import { createRoot, flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createCopyFeedback } from '../createCopyFeedback';

const writeText = vi.fn<(text: string) => Promise<void>>();

vi.stubGlobal('navigator', { clipboard: { writeText } });

beforeEach(() => {
  vi.useFakeTimers();
  writeText.mockResolvedValue();
});

afterEach(() => {
  writeText.mockReset();
  vi.useRealTimers();
});

const setup = () =>
  createRoot((dispose) => ({ ...createCopyFeedback(), dispose }));

const advance = (ms: number) => {
  vi.advanceTimersByTime(ms);
  flush();
};

describe('createCopyFeedback', () => {
  it('should_hold_the_flag_for_two_seconds_when_copied', async () => {
    const { copied, copy, dispose } = setup();

    await copy('text');
    flush();
    advance(1999);
    expect(copied()).toBe(true);

    advance(1);
    expect(copied()).toBe(false);
    dispose();
  });

  it('should_restart_the_countdown_when_copied_again', async () => {
    const { copied, copy, dispose } = setup();

    await copy('text');
    advance(1500);
    await copy('text');
    advance(1500);

    expect(copied()).toBe(true);
    dispose();
  });

  it('should_leave_the_flag_off_when_the_clipboard_refuses', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    const { copied, copy, dispose } = setup();

    await copy('text');
    flush();

    expect(copied()).toBe(false);
    dispose();
  });

  it('should_drop_its_timer_when_disposed', async () => {
    const { copy, dispose } = setup();

    await copy('text');
    dispose();

    expect(vi.getTimerCount()).toBe(0);
  });
});
