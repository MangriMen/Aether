import { expect } from 'vitest';

const offsetOf = (row: HTMLElement) =>
  Number.parseFloat(
    /translateY\((.+)px\)/.exec(row.style.transform)?.[1] ?? '',
  );

/**
 * The height of a row of the virtualized list on screen, whatever it is styled to be. Fails
 * unless the drawn rows sit one right under another, each at its own place in the list.
 */
export const rowHeight = () => {
  const rows = [...document.querySelectorAll<HTMLElement>('[role="option"]')];
  const height = Number.parseFloat(rows[0]?.style.height ?? '');
  const first = rows[0] ? offsetOf(rows[0]) : Number.NaN;

  expect(height).toBeGreaterThan(0);
  expect(first % height).toBe(0);
  expect(rows.map(offsetOf)).toEqual(
    rows.map((_, index) => first + index * height),
  );

  return height;
};
