import { useQuery } from '@tanstack/solid-query';

/**
 * The query of solid-query 6, for code under a `<Loading>` and an `<Errored>`:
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
 */
export const useSuspendingQuery = useQuery;
