import type { JSX } from '@solidjs/web';

import { render } from '@solidjs/web';
import { afterEach, describe, expect, it } from 'vitest';

import { CollapsibleIcon } from '../CollapsibleIcon';

let dispose: (() => void) | undefined;

const mount = (ui: () => JSX.Element) => {
  dispose = render(ui, document.body);
};

const button = () => document.querySelector<HTMLButtonElement>('button')!;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('CollapsibleIcon', () => {
  it('renders a button with a chevron', () => {
    mount(() => <CollapsibleIcon />);

    expect(button()).not.toBeNull();
    expect(button().querySelector('svg')).not.toBeNull();
  });
});
