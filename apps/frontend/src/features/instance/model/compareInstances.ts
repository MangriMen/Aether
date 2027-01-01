type Named = { id: string; name: string };

export const compareById = (a: { id: string }, b: { id: string }) =>
  a.id.localeCompare(b.id);

/** By name, with the numbers in it as numbers; the same names by id. */
export const compareByName = (locale: string) => (a: Named, b: Named) =>
  a.name.localeCompare(b.name, locale, { numeric: true }) || compareById(a, b);
