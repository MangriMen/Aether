import { vi } from 'vitest';

const VIEWPORT = 170;

const originals = {
  getBoundingClientRect: HTMLElement.prototype.getBoundingClientRect,
  scrollTo: Element.prototype.scrollTo,
  offsetHeight: Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    'offsetHeight',
  ),
  offsetWidth: Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    'offsetWidth',
  ),
  clientHeight: Object.getOwnPropertyDescriptor(
    Element.prototype,
    'clientHeight',
  ),
};

const hadResizeObserver = 'ResizeObserver' in globalThis;

/** jsdom has no layout, and a virtualized list draws the rows that fit its height. */
export const fakeLayout = () => {
  HTMLElement.prototype.getBoundingClientRect = () =>
    ({
      width: 200,
      height: VIEWPORT,
      top: 0,
      left: 0,
      right: 200,
      bottom: VIEWPORT,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }) as DOMRect;
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
    configurable: true,
    get: () => VIEWPORT,
  });
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
    configurable: true,
    get: () => 200,
  });
  Object.defineProperty(Element.prototype, 'clientHeight', {
    configurable: true,
    get: () => VIEWPORT,
  });

  // A virtualizer scrolls its list with `scrollTo`, which jsdom does not have.
  Element.prototype.scrollTo = function scrollTo(
    this: Element,
    options?: ScrollToOptions | number,
  ) {
    this.scrollTop = typeof options === 'object' ? (options.top ?? 0) : 0;
    this.dispatchEvent(new Event('scroll'));
  } as Element['scrollTo'];

  if (!hadResizeObserver) {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  }
};

export const restoreLayout = () => {
  HTMLElement.prototype.getBoundingClientRect = originals.getBoundingClientRect;

  for (const [proto, name, desc] of [
    [HTMLElement.prototype, 'offsetHeight', originals.offsetHeight],
    [HTMLElement.prototype, 'offsetWidth', originals.offsetWidth],
    [Element.prototype, 'clientHeight', originals.clientHeight],
  ] as const) {
    if (desc) {
      Object.defineProperty(proto, name, desc);
    } else {
      delete (proto as unknown as Record<string, unknown>)[name];
    }
  }

  Element.prototype.scrollTo = originals.scrollTo;
  vi.unstubAllGlobals();
};
