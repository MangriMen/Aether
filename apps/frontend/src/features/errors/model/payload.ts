/** Reading the untyped parts of an error payload; internal to the module. */
export const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object';

/** The arguments of an error: its own payload, or that of its reason when the cause is the reason's. */
export const getCauseOf = (inner: unknown): unknown => {
  if (!isRecord(inner)) {
    return undefined;
  }

  if (inner.cause !== undefined) {
    return inner.cause;
  }

  return isRecord(inner.reason) && isRecord(inner.reason.payload)
    ? inner.reason.payload.cause
    : undefined;
};
