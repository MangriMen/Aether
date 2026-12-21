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
 *
 * A status always on screen, with no boundary of its own, takes `initialData`
 * (dated 0, so it is asked at once): then it neither waits nor throws, and
 * `isPending` stays false (`isFetched` says whether it has answered). Its
 * refetch still holds every write read together with `data`, so read `data`
 * only inside `latest()`, and an object as a `snapshot` of it: a field of the
 * live store read in an effect during a refetch throws.
 */
export const useSuspendingQuery = useQuery;
