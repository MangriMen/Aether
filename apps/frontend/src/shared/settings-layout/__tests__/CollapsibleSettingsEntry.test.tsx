import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it } from 'vitest';

import { waitUntil } from '@/test/waitUntil';

import { CollapsibleSettingsEntry } from '../CollapsibleSettingsEntry';

let dispose: (() => void) | undefined;

const mount = () => {
  const container = document.createElement('div');
  document.body.append(container);

  dispose = render(
    () => (
      <CollapsibleSettingsEntry
        title='Java'
        description='Where Java is'
        collapsibleContent={<span>details</span>}
      />
    ),
    container,
  );
  flush();

  return container;
};

/** The control that opens the entry: it says whether it is open and is named by the title. */
const toggle = (container: HTMLElement) =>
  container.querySelector<HTMLButtonElement>('button[aria-expanded]')!;

const nameOf = (element: Element) =>
  document.getElementById(element.getAttribute('aria-labelledby')!)
    ?.textContent;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('CollapsibleSettingsEntry', () => {
  it('should_show_the_title_and_keep_the_content_folded_when_rendered', () => {
    const container = mount();

    expect(container.textContent).toContain('Java');
    expect(container.textContent).toContain('Where Java is');
    expect(container.textContent).not.toContain('details');
    expect(toggle(container).getAttribute('aria-expanded')).toBe('false');
    expect(nameOf(toggle(container))).toBe('Java');
  });

  it('should_unfold_and_fold_the_content_when_the_toggle_is_clicked', async () => {
    const container = mount();

    toggle(container).click();

    await waitUntil(() => expect(container.textContent).toContain('details'));
    expect(toggle(container).getAttribute('aria-expanded')).toBe('true');

    toggle(container).click();

    await waitUntil(() =>
      expect(toggle(container).getAttribute('aria-expanded')).toBe('false'),
    );
  });

  it('should_not_show_the_title_as_a_tooltip_over_the_whole_entry', () => {
    const root = mount().firstElementChild;

    expect(root).not.toBeNull();
    expect(root?.hasAttribute('title')).toBe(false);
    expect(root?.hasAttribute('description')).toBe(false);
  });
});
