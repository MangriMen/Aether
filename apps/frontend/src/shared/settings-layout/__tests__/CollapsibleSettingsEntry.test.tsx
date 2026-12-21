import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it } from 'vitest';

import { CollapsibleSettingsEntry } from '../CollapsibleSettingsEntry';

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('CollapsibleSettingsEntry', () => {
  it('should_not_put_the_entry_props_on_the_root_as_attributes_when_rendered', () => {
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

    const root = container.firstElementChild;

    expect(root).not.toBeNull();
    expect(root?.hasAttribute('title')).toBe(false);
    expect(root?.hasAttribute('description')).toBe(false);
  });
});
