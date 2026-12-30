import type {
  ContentCategoryPick,
  ContentEnvironment,
  ContentSearchSort,
} from './contentItem';

// What is picked keeps one order, however it was picked or written in the address: the same
// picks in another order would be another search and another entry of the cache.

/** Nothing picked is no field at all. */
export const nonEmpty = <T>(list: T[]): T[] | undefined =>
  list.length > 0 ? list : undefined;

/** Without repeats, in one order. */
export const sortFilterValues = <T extends string>(values: readonly T[]): T[] =>
  [...new Set(values)].sort();

const categoryToken = ({ group, id }: ContentCategoryPick): string =>
  JSON.stringify([group, id]);

export const sortCategories = (
  categories: readonly ContentCategoryPick[],
): ContentCategoryPick[] =>
  [...new Map(categories.map((pick) => [categoryToken(pick), pick]))]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([, pick]) => pick);

const parseCategory = (token: string): ContentCategoryPick | undefined => {
  try {
    const parsed: unknown = JSON.parse(token);

    if (
      Array.isArray(parsed) &&
      typeof parsed[0] === 'string' &&
      typeof parsed[1] === 'string'
    ) {
      return { group: parsed[0], id: parsed[1] };
    }
  } catch {
    // An address written by hand.
  }

  return undefined;
};

export const encodeCategories = (
  categories: readonly ContentCategoryPick[],
): string[] => sortCategories(categories).map(categoryToken);

export const decodeCategories = (
  tokens: readonly string[],
): ContentCategoryPick[] =>
  sortCategories(
    tokens.map(parseCategory).filter((pick) => pick !== undefined),
  );

// Records, so that a value added to the bindings is a type error here until it is named.
const ENVIRONMENTS: Record<ContentEnvironment, true> = {
  client: true,
  server: true,
};

const SORTS: Record<ContentSearchSort, true> = {
  relevance: true,
  downloads: true,
  follows: true,
  newest: true,
  updated: true,
};

export const CONTENT_ENVIRONMENTS = Object.keys(
  ENVIRONMENTS,
) as readonly ContentEnvironment[];

export const isContentEnvironment = (
  value: string,
): value is ContentEnvironment => Object.hasOwn(ENVIRONMENTS, value);

export const isContentSearchSort = (
  value: string | undefined,
): value is ContentSearchSort =>
  value !== undefined && Object.hasOwn(SORTS, value);
