/**
 * @public
 * Pretty JSON of a value as it is now. For debugging: `console.log` shows a store as it is
 * when expanded, not when logged. Pass the value, not the accessor: `jsonify(count())`.
 * Reads the whole store, so wrap it in `untrack` inside a component, memo or effect.
 */
export const jsonify = (value: unknown): string | undefined =>
  JSON.stringify(value, null, 2);
