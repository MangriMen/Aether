type SpectaRequestId = string & { readonly __brand: 'RequestId' };

type DropRequestId<T extends unknown[]> = T extends [
  ...infer Rest,
  SpectaRequestId,
]
  ? Rest
  : never;

// Stops at the first optional element, which in a generated command is the trailing `options`.
type WithoutInvokeOptions<T extends unknown[]> = T extends [
  infer Head,
  ...infer Tail,
]
  ? [Head, ...WithoutInvokeOptions<Tail>]
  : [];

// oxlint-disable-next-line @typescript-eslint/no-explicit-any
type Command = (...args: any[]) => Promise<unknown>;

type StrippedCommands<T extends Record<string, Command>> = {
  [K in keyof T]: (
    ...args: WithoutInvokeOptions<Parameters<T[K]>>
  ) => ReturnType<T[K]>;
};

// Every generated command ends with `options?: InvokeOptions`. TanStack Query hands `queryFn`
// and `mutationFn` a context after their own arguments, which would be sent as those options.
export const withoutInvokeOptions = <T extends Record<string, Command>>(
  commands: T,
): StrippedCommands<T> =>
  Object.fromEntries(
    Object.entries(commands).map(([name, command]) => {
      const length = command.length - 1;
      const stripped = (...args: unknown[]) =>
        command(...args.slice(0, length));

      // `withIdempotency` counts a command's arguments by its `length`.
      return [
        name,
        Object.defineProperty(stripped, 'length', { value: length }),
      ];
    }),
  ) as unknown as StrippedCommands<T>;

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
