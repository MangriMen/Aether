import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it } from 'vitest';

import { ContentVersionBadgeList } from '../ContentVersionBadgeList';

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('ContentVersionBadgeList', () => {
  it('should_render_a_badge_per_item_without_an_items_attribute_when_rendered', () => {
    const container = document.createElement('div');
    document.body.append(container);

    dispose = render(
      () => <ContentVersionBadgeList items={['1.20.1', '1.21']} />,
      container,
    );
    flush();

    const root = container.firstElementChild;

    expect(
      [...(root?.children ?? [])].map((badge) => badge.textContent),
    ).toEqual(['1.20.1', '1.21']);
    expect(root?.hasAttribute('items')).toBe(false);
  });
});
