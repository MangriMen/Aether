import { isNil } from './isNil';

/**
 * Merges objects, skipping undefined values.
 * Later sources overwrite earlier ones.
 */
export function mergeDefined<T extends object>(
  ...sources: Array<Partial<T> | undefined>
): Partial<T> {
  return sources.reduce<Partial<T>>((acc, source) => {
    if (isNil(source)) {
      return acc;
    }

    const definedEntries = Object.entries(source).filter(
      ([_, v]) => v !== undefined,
    );

    return { ...acc, ...Object.fromEntries(definedEntries) };
  }, {});
}
