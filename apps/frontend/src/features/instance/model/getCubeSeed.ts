import { getSeedFromId } from '@/features/world';

/** The number the cube and the island are drawn from: the stored one, or else that of the id. */
export const getCubeSeed = (source: {
  id: string;
  cubeSeed: number | null | undefined;
}): number => source.cubeSeed ?? getSeedFromId(source.id);
