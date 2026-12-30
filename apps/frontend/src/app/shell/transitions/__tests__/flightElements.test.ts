import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { findPlaceOnPage, findSource } from '../flightElements';
import { pairFlights } from '../flightPairs';

const rect = (top: number) => new DOMRect(0, top, 10, 10);

/** A card on the home page and the header of the page of the same instance. */
const lay = (cardButton = '', cardTop = 0) => {
  document.body.innerHTML = `
    <div data-flight-scope="a" id="header">
      <span data-flight="picture"></span><button data-flight="action"></button>
    </div>
    <div data-page="">
      <div data-flight-scope="a" id="card" data-top="${cardTop}">
        <span data-flight="picture"></span>
        <button data-flight="action" style="${cardButton}"></button>
      </div>
    </div>
  `;
};

const flown = () =>
  pairFlights(
    findSource('a', document.querySelector('#header')!),
    findPlaceOnPage('a'),
  ).map((flight) => flight.name);

beforeEach(() => {
  // The test environment lays nothing out: the card is where `data-top` says.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      const top = this.closest<HTMLElement>('[data-top]')?.dataset.top;

      return rect(Number(top ?? 0));
    },
  );
});

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('the pairs of a flight', () => {
  it('should fly what both sides show', () => {
    lay();

    expect(flown()).toEqual(['flight-picture', 'flight-action']);
  });

  it('should not fly to a button that has faded out', () => {
    lay('opacity: 0');

    expect(flown()).toEqual(['flight-picture']);
  });

  it('should not fly to a place out of the visible area', () => {
    lay('', window.innerHeight + 100);

    expect(flown()).toEqual([]);
  });
});
