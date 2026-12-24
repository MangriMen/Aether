import { describe, expect, it } from 'vitest';

import { withIdempotency } from '../tauri';

type RequestId = string & { readonly __brand: 'RequestId' };

// Shaped like a generated command: the id is the last declared parameter.
const createCommand = () => {
  const calls: unknown[][] = [];

  const fn = (name: string, requestId: RequestId) => {
    calls.push([name, requestId]);

    return Promise.resolve();
  };

  return { calls, fn };
};

describe('withIdempotency', () => {
  it('gives every call a new id', async () => {
    const { calls, fn } = createCommand();
    const wrapped = withIdempotency(fn);

    await wrapped('a');
    await wrapped('a');

    expect(calls[0]?.[1]).toEqual(expect.any(String));
    expect(calls[0]?.[1]).not.toBe(calls[1]?.[1]);
  });

  it('cuts off arguments the command does not take, so the id stays in its place', async () => {
    const received: unknown[][] = [];

    const fn = function (_name: string, _requestId: RequestId) {
      // oxlint-disable-next-line prefer-rest-params
      received.push([...arguments]);

      return Promise.resolve();
    };

    // A mutation function is handed a context after its variables.
    const wrapped = withIdempotency(fn) as (
      ...args: unknown[]
    ) => Promise<void>;

    await wrapped('a', { context: true });

    expect(received).toEqual([['a', expect.any(String)]]);
  });
});
