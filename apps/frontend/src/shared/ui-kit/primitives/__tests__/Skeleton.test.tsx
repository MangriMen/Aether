import type { JSX } from '@solidjs/web';

import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it } from 'vitest';

import { Skeleton } from '../Skeleton';

let dispose: (() => void) | undefined;

const mount = (ui: () => JSX.Element) => {
  dispose = render(ui, document.body);
  flush();
  return document.body.firstElementChild as HTMLElement;
};

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('Skeleton', () => {
  // An inline size would beat the caller's classes and leave an empty block flat.
  it('leaves the size to the classes when no size props are given', () => {
    const skeleton = mount(() => <Skeleton class='h-4 w-2/3' />);

    expect(skeleton.style.width).toBe('');
    expect(skeleton.style.height).toBe('');
    expect(skeleton.classList).toContain('h-4');
    expect(skeleton.classList).toContain('w-2/3');
    expect(skeleton.classList).not.toContain('w-full');
  });

  it('takes the full width by default', () => {
    const skeleton = mount(() => <Skeleton height={32} />);

    expect(skeleton.classList).toContain('w-full');
    expect(skeleton.style.height).toBe('32px');
  });

  it('sizes the block from the size props', () => {
    const skeleton = mount(() => <Skeleton height={16} width={128} />);

    expect(skeleton.style.width).toBe('128px');
    expect(skeleton.style.height).toBe('16px');
  });

  it('makes a circle from the height', () => {
    const skeleton = mount(() => <Skeleton circle height={48} />);

    expect(skeleton.style.width).toBe('48px');
    expect(skeleton.style.height).toBe('48px');
  });
});
