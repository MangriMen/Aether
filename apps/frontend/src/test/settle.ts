// On Solid 1.9 signal writes are synchronous, so this is a no-op.
// When moving to Solid 2 the body becomes `flush()`; the calls in tests are already in place.
export const settle = (): void => {};
