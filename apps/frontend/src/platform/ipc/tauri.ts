type SpectaRequestId = string & { readonly __brand: 'RequestId' };

type DropRequestId<T extends unknown[]> = T extends [
  ...infer Rest,
  SpectaRequestId,
]
  ? Rest
  : never;

// Guards against one call reaching the backend as two requests: Tauri sends the same message
// again over `postMessage` when its `ipc://` fetch fails (a page reload), and the backend
// rejects an id that is running or has recently finished; the resend gets that error, not the
// first result. It does not stop a double click: every call gets a new id, so that is left to
// the state of the button (`isPending`).
export const withIdempotency = <
  // oxlint-disable-next-line @typescript-eslint/no-explicit-any
  Fn extends (...args: any[]) => Promise<unknown>,
>(
  fn: Fn &
    (Parameters<Fn> extends [...unknown[], SpectaRequestId]
      ? unknown
      : [
          'TypeError: The command is missing the RequestId parameter at the end',
        ]),
): ((...args: DropRequestId<Parameters<Fn>>) => ReturnType<Fn>) => {
  const originalFn = fn as unknown as (
    ...args: [...DropRequestId<Parameters<Fn>>, SpectaRequestId]
  ) => ReturnType<Fn>;

  return (...args: DropRequestId<Parameters<Fn>>): ReturnType<Fn> => {
    const requestId = crypto.randomUUID() as SpectaRequestId;

    const expectedArgsCount = originalFn.length - 1;
    const cleanArgs = args.slice(0, expectedArgsCount) as typeof args;

    return originalFn(...cleanArgs, requestId);
  };
};
