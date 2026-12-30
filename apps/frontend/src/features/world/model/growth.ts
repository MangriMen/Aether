/** The four neighbors of a cell of a plane. */
export const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

export interface Growth {
  /** The cells in the order the growth reached them. */
  order: number[];
  /** When each cell was reached; 1e9 for one that never was. */
  time: Float32Array;
}

export interface GrowthField {
  /** How long every cell takes to let the growth through. */
  slow: readonly number[];
  /** Where it starts: a cell and its time. A later entry of a cell wins. */
  starts: readonly (readonly [number, number])[];
  getNeighbors: (cell: number) => readonly number[];
}

/** Always the earliest cell of the front; equal ones in the order they came. */
export const grow = ({ slow, starts, getNeighbors }: GrowthField): Growth => {
  const time = new Float32Array(slow.length).fill(1e9);
  const front = new Set<number>();
  const done = new Set<number>();
  const at = (cell: number) => time[cell] as number;

  const reach = (cell: number, when: number) => {
    time[cell] = when;
    front.add(cell);
  };

  for (const [cell, when] of starts) {
    reach(cell, when);
  }

  while (front.size) {
    let next = Infinity;

    for (const cell of front) {
      if (next === Infinity || at(cell) < at(next)) {
        next = cell;
      }
    }

    front.delete(next);
    done.add(next);

    for (const neighbor of getNeighbors(next)) {
      const when = at(next) + (slow[neighbor] as number);

      if (!done.has(neighbor) && when < at(neighbor)) {
        reach(neighbor, when);
      }
    }
  }

  return { order: [...done], time };
};
