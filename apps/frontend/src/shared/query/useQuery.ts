import { useQuery as useSolidQuery } from '@tanstack/solid-query';

/**
 * The `useQuery` of solid-query 6 as it is, for code under a `<Loading>` and an `<Errored>`:
 * - reading `data` before the first answer suspends to the nearest `<Loading>`;
 * - an error with no data to show throws to the nearest `<Errored>`;
 * - a refetch error with data to show keeps the data (unless `throwOnError`);
 * - a refetch keeps the previous data until the answer; `isFetching` shows it;
 * - a disabled query with nothing cached suspends until it is enabled.
 *
 * Call it in the component body and read `data` only inside its boundary,
 * under `<Show when={query.data}>`: components that read props untracked
 * (Kobalte) fail on a pending read instead of waiting. `QueryBoundary` from
 * the ui-kit puts the three together.
 *
 * Call it outside the boundary and pass the data down as props: a second
 * observer of the same query mounted under the boundary, after a failed first
 * load and a retry, never settles (rc.7: an endless loop, or the error stays).
 * `useAnsweredQuery`, and hooks built on it such as `useInstance`, are observers too.
 *
 * A status always on screen, with no boundary of its own, is `useAnsweredQuery`.
 */
export const useQuery = useSolidQuery;
