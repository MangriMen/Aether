import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const errorMock = vi.fn<(message: string) => Promise<void>>();

vi.mock('@tauri-apps/plugin-log', () => ({
  error: (message: string) => errorMock(message),
}));

const load = async () => {
  vi.resetModules();
  return import('../log');
};

describe('formatLogData', () => {
  it('formats an Error as name: message with at most 5 stack frames', async () => {
    const { formatLogData } = await load();
    const err = new TypeError('boom');
    err.stack = [
      'TypeError: boom',
      ...Array.from({ length: 9 }, (_, i) => `    at fn${i} (file.ts:1:1)`),
    ].join('\n');

    const lines = formatLogData([err]).split('\n');

    expect(lines[0]).toBe('TypeError: boom');
    expect(lines).toHaveLength(6);
  });

  const circular: Record<string, unknown> = {};
  circular.self = circular;
  const shared = { a: { b: 1 } };

  it.each([
    [
      'a launcher-error-like object as type.code',
      [{ type: 'instance', payload: { code: 'NOT_FOUND', id: 'secret' } }],
      'instance.NOT_FOUND',
    ],
    ['an arbitrary object as JSON', ['ctx', { a: 1 }], 'ctx {"a":1}'],
    ['a circular structure', [circular], '{"self":"[Circular]"}'],
    [
      'an object referred to twice both times',
      [{ x: shared, y: shared, list: [shared] }],
      '{"x":{"a":{"b":1}},"y":{"a":{"b":1}},"list":[{"a":{"b":1}}]}',
    ],
  ])('formats %s', async (_, data, expected) => {
    const { formatLogData } = await load();

    expect(formatLogData(data)).toBe(expected);
  });

  it('truncates the result to 2000 characters', async () => {
    const { formatLogData } = await load();

    expect(formatLogData(['x'.repeat(5000)])).toHaveLength(2000);
  });
});

describe('logError', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    errorMock.mockReset();
    errorMock.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('drops an identical message within 10 seconds and allows it afterwards', async () => {
    const { logError } = await load();

    logError('same');
    logError('same');
    vi.advanceTimersByTime(9_000);
    logError('same');
    expect(errorMock).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1_500);
    logError('same');
    expect(errorMock).toHaveBeenCalledTimes(2);
  });

  it('sends at most 20 records per minute and says once that it skips', async () => {
    const { logError } = await load();

    for (let i = 0; i < 30; i++) {
      logError(`message ${i}`);
    }

    expect(errorMock).toHaveBeenCalledTimes(21);
    expect(errorMock).toHaveBeenLastCalledWith(
      '[LOG] rate limit reached, some records are skipped',
    );

    vi.advanceTimersByTime(61_000);
    logError('later');
    expect(errorMock).toHaveBeenCalledTimes(22);
  });

  it.each([
    ['rejects', () => Promise.reject(new Error('no tauri'))],
    [
      'throws synchronously',
      (): Promise<void> => {
        throw new Error('no ipc');
      },
    ],
  ])('does not throw when the plugin %s', async (_, fail) => {
    errorMock.mockImplementation(fail);
    const { logError } = await load();

    expect(() => logError('x')).not.toThrow();
    await vi.advanceTimersByTimeAsync(0);
  });
});
