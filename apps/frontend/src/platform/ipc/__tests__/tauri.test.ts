import { describe, expect, it } from 'vitest';

import { withIdempotency, withoutInvokeOptions } from '../tauri';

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

describe('withoutInvokeOptions', () => {
  // Shaped like a generated command: `options` comes after the declared parameters.
  const createCommands = () => {
    const received: unknown[][] = [];

    const commands = {
      list(_options?: object) {
        // oxlint-disable-next-line prefer-rest-params
        received.push([...arguments]);

        return Promise.resolve();
      },
      edit(_name: string, _requestId: RequestId, _options?: object) {
        // oxlint-disable-next-line prefer-rest-params
        received.push([...arguments]);

        return Promise.resolve();
      },
    };

    return { received, commands };
  };

  it('does not pass what follows the arguments on as invoke options', async () => {
    const { received, commands } = createCommands();
    const list = withoutInvokeOptions(commands).list as (
      ...args: unknown[]
    ) => Promise<void>;

    await list({ context: true });

    expect(received).toEqual([[]]);
  });

  it('keeps the request id in its place under withIdempotency', async () => {
    const { received, commands } = createCommands();
    const edit = withIdempotency(withoutInvokeOptions(commands).edit) as (
      ...args: unknown[]
    ) => Promise<void>;

    await edit('a', { context: true });

    expect(received).toEqual([['a', expect.any(String)]]);
  });
});
