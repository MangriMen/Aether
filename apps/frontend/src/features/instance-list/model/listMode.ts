/** With this many or fewer all are in sight, and there is nothing to search among. */
const FEW_INSTANCES = 3;

export const isFewCount = (count: number) =>
  count > 0 && count <= FEW_INSTANCES;

/** What the page is by the number of its instances. */
export type ListMode = 'unknown' | 'empty' | 'few' | 'many';

export const getListMode = ({
  hasAnswered,
  isComplete,
  count,
}: {
  /** Both lists have answered, with their instances or with a failure. */
  hasAnswered: boolean;
  /** Both lists have their instances. */
  isComplete: boolean;
  count: number;
}): ListMode => {
  if (!hasAnswered) {
    return 'unknown';
  }

  if (count === 0) {
    // A list that has failed says nothing of how many there are.
    return isComplete ? 'empty' : 'unknown';
  }

  return isFewCount(count) ? 'few' : 'many';
};
