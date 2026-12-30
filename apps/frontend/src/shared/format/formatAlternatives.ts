/** A choice of one of several names: `Fabric or Quilt`. */
export const formatAlternatives = (
  names: readonly string[],
  locale: string,
): string => new Intl.ListFormat(locale, { type: 'disjunction' }).format(names);
