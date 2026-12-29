/** For what comes from storage: whether it is one of the known values. */
export const isOneOf = <T extends string>(
  values: readonly T[],
  value: unknown,
): value is T => values.includes(value as T);
