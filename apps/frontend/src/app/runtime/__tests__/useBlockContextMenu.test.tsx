import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it } from 'vitest';

import { useBlockContextMenu } from '../useBlockContextMenu';

let dispose: (() => void) | undefined;

const mount = () => {
  dispose = render(() => {
    useBlockContextMenu();
    return null;
  }, document.createElement('div'));
  flush();
};

/** Right-clicks a node and tells whether the native menu was suppressed. */
const isMenuPrevented = (target: Node) => {
  const event = new MouseEvent('contextmenu', {
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(event);
  return event.defaultPrevented;
};

const append = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  parent: Node = document.body,
) => parent.appendChild(document.createElement(tag));

describe('useBlockContextMenu', () => {
  afterEach(() => {
    dispose?.();
    dispose = undefined;
    document.body.replaceChildren();
  });

  it('should_prevent_context_menu_on_ordinary_element', () => {
    mount();

    expect(isMenuPrevented(append('div'))).toBe(true);
  });

  it.each(['input', 'select', 'textarea'] as const)(
    'should_keep_context_menu_on_%s',
    (tag) => {
      mount();

      expect(isMenuPrevented(append(tag))).toBe(false);
    },
  );

  it('should_keep_context_menu_inside_context_menu_safe_area', () => {
    mount();
    const area = append('div');
    area.dataset.contextMenuSafe = 'true';

    expect(isMenuPrevented(area)).toBe(false);
    expect(isMenuPrevented(append('span', area))).toBe(false);
  });

  it('should_keep_context_menu_when_target_is_not_an_element', () => {
    mount();
    const text = append('div').appendChild(document.createTextNode('text'));

    expect(isMenuPrevented(text)).toBe(false);
  });

  it('should_stop_preventing_context_menu_after_dispose', () => {
    mount();
    const target = append('div');

    dispose?.();
    dispose = undefined;

    expect(isMenuPrevented(target)).toBe(false);
  });
});
