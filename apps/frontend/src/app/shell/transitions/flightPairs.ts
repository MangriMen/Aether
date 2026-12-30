/** What a place of an instance or a mod may show, as marked by `data-flight`. */
export const FLIGHT_PARTS = ['picture', 'island', 'title', 'action'] as const;

type FlightPart = (typeof FLIGHT_PARTS)[number];

export type FlightPlace<T> = Partial<Record<FlightPart, T>>;

export type Flight<T> = {
  /** The `view-transition-name` of both ends: after the part it flies from. */
  name: `flight-${FlightPart}`;
  from: T;
  to: T;
};

/**
 * Which element becomes which. Each part goes to its own kind; where one place has only a
 * picture and the other only an island, the one turns into the other. Every name is given once.
 */
export const pairFlights = <T>(
  from: FlightPlace<T>,
  to: FlightPlace<T>,
): Flight<T>[] => {
  const flights: Flight<T>[] = [];

  for (const part of FLIGHT_PARTS) {
    const start = from[part];
    const end = to[part];

    if (start !== undefined && end !== undefined) {
      flights.push({ name: `flight-${part}`, from: start, to: end });
    }
  }

  const isPictured = flights.some(
    ({ name }) => name === 'flight-picture' || name === 'flight-island',
  );

  if (!isPictured) {
    const start = from.picture ?? from.island;
    const end = to.picture ?? to.island;

    if (start !== undefined && end !== undefined) {
      const part = from.picture !== undefined ? 'picture' : 'island';
      flights.push({ name: `flight-${part}`, from: start, to: end });
    }
  }

  return flights;
};
